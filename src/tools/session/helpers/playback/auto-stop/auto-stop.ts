// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import {
  beginLiveApiScope,
  endLiveApiScope,
} from "#src/live-api-adapter/live-api-release.ts";
import {
  abletonBeatsToBarBeat,
  abletonBeatsToDuration,
} from "#src/notation/barbeat/time/barbeat-time.ts";
import { errorMessage } from "#src/shared/error-message.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { maxError } from "#src/shared/max/v8-max-console.ts";
import { waitUntil } from "#src/shared/max/v8-wait-until.ts";
import { detachWarningCapture } from "#src/shared/max/v8-warning-capture.ts";
import { type MaybePromise } from "#src/tools/shared/write-pipeline/write-pipeline-types.ts";
import { songMeter } from "#src/tools/shared/validation/helpers/song-meter.ts";
import { type ArrangementEnd } from "./arrangement-end.ts";
import {
  countPlayed,
  type PlayedCount,
  type PlayedEnd,
  startPlayedCount,
} from "./played-time.ts";

const POLL_MS = 20;
/**
 * Live keeps answering with the old playhead and play state for a moment after
 * start_playing (up to about 75 ms seen), so nothing is read until this passes.
 * A fire shows on its track's fired_slot_index only after the request too, so
 * a slot not shown as fired by then is taken as launched.
 */
const START_SETTLE_MS = 200;
/** How long a transport that never reads as playing is given to start */
const START_GRACE_MS = 1000;
/** Left of the request's time once a hold is over */
const DEADLINE_MARGIN_MS = 5000;
/** The longest one call holds */
const MAX_HOLD_MS = 30_000;
/**
 * How long before the end an endTime stop is sent. Sent at the end it lands
 * late, and a listener hears the start of the next hit. Measured to land from
 * right on the end to about 40 ms before it.
 */
const STOP_LEAD_MS = 55;
/** Live moves the playhead every 60 ms or so: one still for longer has stalled */
const MAX_STEP_MS = 80;
/** A playhead this far behind its last reading was moved, not rounded */
const JUMP_BACK_BEATS = 0.01;

/** A stop at a song position (endTime), or once enough has played (endAfter). */
type StopPlan =
  | { at: ArrangementEnd; after?: undefined }
  | { at?: undefined; after: { end: PlayedEnd; count: PlayedCount } };

/** A stop waiting for the playhead. Holds numbers only, never a LiveAPI. */
type ArmedStop = StopPlan & {
  armedAt: number;
  /** The call started the transport, which Live answers late on */
  started: boolean;
  sawPlaying: boolean;
  lastBeats: number | null;
  /** When lastBeats was first read */
  lastMovedAt: number;
};

/** How the last armed stop ended. */
interface EndedStop {
  how: "stopped" | "stopped-early" | "moved-back";
  atBeats: number;
  /** endAfter: its length, and how much played */
  after?: { end: PlayedEnd; playedBeats: number };
}

/** What a playback result says of the stop, and of the transport. */
export interface AutoStopReport {
  line: string;
  playing: boolean;
}

const ENDED_LINES: Record<EndedStop["how"], string> = {
  stopped: "stopped at {at}",
  "stopped-early": "stopped early at {at}",
  "moved-back": "cancelled: the playhead was moved back to {at}",
};

// An endAfter stop never ends moved back.
const ENDED_AFTER_LINES: Partial<Record<EndedStop["how"], string>> = {
  stopped: "stopped after {length}",
  "stopped-early": "stopped early after {played}",
};

let armed: ArmedStop | null = null;
let ended: EndedStop | null = null;

/**
 * Stop the transport when the playhead reaches a song position, or once a
 * length has played. The watch runs on after the request returns, so the stop
 * lands whether or not anything is waiting for it. It ends without stopping
 * when the transport stops first, or, for a position, when the playhead is
 * moved back. Arming replaces any stop already armed.
 * @param stop - Where to stop, or how long to play
 */
export function armAutoStop(stop: ArrangementEnd | PlayedEnd): void {
  const armedAt = Date.now();
  const plan: StopPlan =
    "lengthBeats" in stop
      ? { after: { end: stop, count: startPlayedCount(stop, armedAt) } }
      : { at: stop };
  const mine: ArmedStop = {
    ...plan,
    armedAt,
    started: plan.at != null || stop.fromBeats != null,
    sawPlaying: false,
    lastBeats: null,
    lastMovedAt: armedAt,
  };

  armed = mine;
  ended = null;

  // Detached: the watch outlives the request, so its warnings have no response
  // to ride.
  detachWarningCapture(() =>
    waitUntil(() => armed !== mine || watchPlayhead(mine), {
      pollingInterval: POLL_MS,
      maxRetries: Infinity,
    }),
  );
}

/**
 * Hold the request until the armed stop ends, or the request runs short of
 * time. The watch carries on either way.
 * @param deadline - When the request must finish, if it says
 * @returns Nothing, as a promise only when it holds
 */
export function awaitAutoStop(deadline?: number | null): MaybePromise<void> {
  const mine = armed;
  const holdMs = Math.min(
    MAX_HOLD_MS,
    deadline == null ? MAX_HOLD_MS : deadline - Date.now() - DEADLINE_MARGIN_MS,
  );

  if (mine == null || holdMs <= 0) {
    return;
  }

  const holdEndsAt = Date.now() + holdMs;

  return waitUntil(() => armed !== mine || Date.now() >= holdEndsAt, {
    pollingInterval: POLL_MS,
    maxRetries: Math.ceil(holdMs / POLL_MS) + 10,
  }).then(() => {});
}

/**
 * Drop the armed stop and what the last one did: a new play or a stop replaces
 * both.
 */
export function clearAutoStop(): void {
  armed = null;
  ended = null;
}

/** Forget how the last stop ended, once the transport has moved on from it. */
export function forgetEndedAutoStop(): void {
  ended = null;
}

/**
 * @returns Whether the last armed stop has ended with the transport stopped
 */
export function autoStopLanded(): boolean {
  return ended != null && ended.how !== "moved-back";
}

/**
 * What to say of the armed stop, or of the last one once it has ended.
 * @param liveSet - The live_set object
 * @returns The line for the result and whether the transport plays, or null
 *   when no stop was armed
 */
export function autoStopReport(liveSet: LiveAPI): AutoStopReport | null {
  if (armed != null) {
    const beatsLeft =
      armed.after == null
        ? armed.at.endBeats - (armed.lastBeats ?? armed.at.fromBeats)
        : armed.after.end.lengthBeats - armed.after.count.playedBeats;
    const tempo = liveSet.getProperty("tempo") as number;
    const secondsLeft = Math.max(1, Math.ceil((beatsLeft * 60) / tempo));

    return {
      line: `playing, about ${secondsLeft}s left; wait-for-stop holds until it stops`,
      playing: true,
    };
  }

  if (ended == null) {
    return null;
  }

  return {
    line: endedLine(ended),
    playing: !autoStopLanded(),
  };
}

// --- Helpers below main exports ---

/**
 * One look at the playhead, stopping the transport once it is at the end.
 * @param mine - The stop this watch belongs to
 * @returns True when the watch is over
 */
function watchPlayhead(mine: ArmedStop): boolean {
  const waited = Date.now() - mine.armedAt;

  if (mine.started && waited < START_SETTLE_MS) {
    return false;
  }

  // A scope of its own: the watch runs between requests, where nothing else
  // would release the objects it builds.
  beginLiveApiScope();

  try {
    const liveSet = LiveAPI.from(livePath.liveSet);
    const beats = liveSet.getProperty("current_song_time") as number;

    if (!((liveSet.getProperty("is_playing") as number) > 0)) {
      return mine.sawPlaying || waited >= START_GRACE_MS
        ? endWatch(mine, "stopped-early", beats)
        : false;
    }

    mine.sawPlaying = true;

    if (mine.after == null) {
      if (mine.lastBeats != null && beats < mine.lastBeats - JUMP_BACK_BEATS) {
        return endWatch(mine, "moved-back", beats);
      }

      if (beats !== mine.lastBeats) {
        mine.lastBeats = beats;
        mine.lastMovedAt = Date.now();
      }

      if (!reachesEnd(liveSet, mine.at.endBeats, beats, mine.lastMovedAt)) {
        return false;
      }
    } else if (
      !countPlayed(
        liveSet,
        mine.after.end,
        mine.after.count,
        beats,
        waited >= START_SETTLE_MS,
      )
    ) {
      return false;
    }

    stopKeepingStartTime(liveSet);

    return endWatch(mine, "stopped", mine.at?.endBeats ?? beats);
  } catch (error) {
    maxError(`Producer Pal couldn't stop playback: ${errorMessage(error)}`);
    armed = null;

    return true;
  } finally {
    endLiveApiScope();
  }
}

/**
 * Whether to send an endTime stop now. The playhead is read in steps, so where
 * it is between them is worked out from the tempo. A recording waits for the
 * playhead to pass the end instead: better a take that runs over than one cut
 * short.
 * @param liveSet - The live_set object
 * @param endBeats - Where to stop
 * @param beats - The playhead as read
 * @param movedAt - When it was first read there
 * @returns True once it is time to stop
 */
function reachesEnd(
  liveSet: LiveAPI,
  endBeats: number,
  beats: number,
  movedAt: number,
): boolean {
  if (beats >= endBeats) {
    return true;
  }

  const beatsPerMs = (liveSet.getProperty("tempo") as number) / 60_000;
  const aheadMs = Math.min(Date.now() - movedAt, MAX_STEP_MS) + STOP_LEAD_MS;

  return (
    beats + aheadMs * beatsPerMs >= endBeats &&
    !((liveSet.getProperty("record_mode") as number) > 0)
  );
}

/**
 * @param mine - The stop that ended
 * @param how - How it ended
 * @param atBeats - Where the playhead was
 * @returns True, for the watch to end on
 */
function endWatch(
  mine: ArmedStop,
  how: EndedStop["how"],
  atBeats: number,
): true {
  armed = null;
  ended = {
    how,
    atBeats,
    ...(mine.after != null && {
      after: {
        end: mine.after.end,
        playedBeats: mine.after.count.playedBeats,
      },
    }),
  };

  return true;
}

/**
 * @param ended - How the last stop ended
 * @param ended.how - How it ended
 * @param ended.atBeats - Where the playhead was
 * @param ended.after - endAfter: the stop, and how much played
 * @returns What the result says of it
 */
function endedLine({ how, atBeats, after }: EndedStop): string {
  const afterLine = after == null ? undefined : ENDED_AFTER_LINES[how];

  if (after != null && afterLine != null) {
    const { length, numerator, denominator } = after.end;

    // In the meter the length was read in, which a scene can change since.
    return afterLine
      .replace("{length}", length)
      .replace(
        "{played}",
        abletonBeatsToDuration(
          toBeat(after.playedBeats),
          numerator,
          denominator,
        ),
      );
  }

  const { numerator, denominator } = songMeter();

  return ENDED_LINES[how].replace(
    "{at}",
    abletonBeatsToBarBeat(toBeat(atBeats), numerator, denominator),
  );
}

/**
 * @param beats - A playhead reading, or beats played
 * @returns It to the beat: the playhead is only read every 20 ms or so
 */
function toBeat(beats: number): number {
  return Math.floor(beats + JUMP_BACK_BEATS);
}

/**
 * Stop the transport. Live sends the start position to the top when the
 * transport was already stopped, which a stop racing the user's own can hit, so
 * it is put back. Only when it moved: nothing here closes an undo step.
 * @param liveSet - The live_set object
 */
function stopKeepingStartTime(liveSet: LiveAPI): void {
  const startBeats = liveSet.getProperty("start_time") as number;

  liveSet.call("stop_playing");

  if (liveSet.getProperty("start_time") !== startBeats) {
    liveSet.set("start_time", startBeats);
  }
}
