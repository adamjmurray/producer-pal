// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import {
  beginLiveApiScope,
  endLiveApiScope,
} from "#src/live-api-adapter/live-api-release.ts";
import { abletonBeatsToBarBeat } from "#src/notation/barbeat/time/barbeat-time.ts";
import { errorMessage } from "#src/shared/error-message.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { maxError } from "#src/shared/max/v8-max-console.ts";
import { waitUntil } from "#src/shared/max/v8-wait-until.ts";
import { detachWarningCapture } from "#src/shared/max/v8-warning-capture.ts";
import { type MaybePromise } from "#src/tools/shared/write-pipeline/write-pipeline-types.ts";
import { songMeter } from "#src/tools/shared/validation/helpers/song-meter.ts";

const POLL_MS = 20;
/**
 * Live keeps answering with the old playhead and play state for a moment after
 * start_playing (up to about 75 ms seen), so nothing is read until this passes.
 */
const START_SETTLE_MS = 200;
/** How long a transport that never reads as playing is given to start */
const START_GRACE_MS = 1000;
/** Left of the request's time once a hold is over */
const DEADLINE_MARGIN_MS = 5000;
/** The longest one call holds */
const MAX_HOLD_MS = 30_000;
/** A playhead this far behind its last reading was moved, not rounded */
const JUMP_BACK_BEATS = 0.01;

/** A stop waiting for the playhead. Holds numbers only, never a LiveAPI. */
interface ArmedStop {
  endBeats: number;
  /** Where playback began, for the time left before the playhead is read */
  fromBeats: number;
  armedAt: number;
  sawPlaying: boolean;
  lastBeats: number | null;
}

/** How the last armed stop ended. */
interface EndedStop {
  how: "stopped" | "stopped-early" | "moved-back";
  atBeats: number;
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

let armed: ArmedStop | null = null;
let ended: EndedStop | null = null;

/**
 * Stop the transport when the playhead reaches a song position. The watch runs
 * on after the request returns, so the stop lands whether or not anything is
 * waiting for it. It ends without stopping when the transport stops first or
 * the playhead is moved back.
 * @param endBeats - Where to stop, in beats
 * @param fromBeats - Where playback began, in beats
 */
export function armAutoStop(endBeats: number, fromBeats: number): void {
  const mine: ArmedStop = {
    endBeats,
    fromBeats,
    armedAt: Date.now(),
    sawPlaying: false,
    lastBeats: null,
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
 * What to say of the armed stop, or of the last one once it has ended.
 * @param liveSet - The live_set object
 * @returns The line for the result and whether the transport plays, or null
 *   when no stop was armed
 */
export function autoStopReport(liveSet: LiveAPI): AutoStopReport | null {
  if (armed != null) {
    const beatsLeft = armed.endBeats - (armed.lastBeats ?? armed.fromBeats);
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

  const { numerator, denominator } = songMeter();
  // To the beat: the playhead is only read every 20 ms or so.
  const at = abletonBeatsToBarBeat(
    Math.floor(ended.atBeats + JUMP_BACK_BEATS),
    numerator,
    denominator,
  );

  return {
    line: ENDED_LINES[ended.how].replace("{at}", at),
    playing: ended.how === "moved-back",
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

  if (waited < START_SETTLE_MS) {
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
        ? endWatch("stopped-early", beats)
        : false;
    }

    if (mine.lastBeats != null && beats < mine.lastBeats - JUMP_BACK_BEATS) {
      return endWatch("moved-back", beats);
    }

    mine.sawPlaying = true;
    mine.lastBeats = beats;

    if (beats < mine.endBeats) {
      return false;
    }

    stopKeepingStartTime(liveSet);

    return endWatch("stopped", mine.endBeats);
  } catch (error) {
    maxError(`Producer Pal couldn't stop playback: ${errorMessage(error)}`);
    armed = null;

    return true;
  } finally {
    endLiveApiScope();
  }
}

/**
 * @param how - How the armed stop ended
 * @param atBeats - Where the playhead was
 * @returns True, for the watch to end on
 */
function endWatch(how: EndedStop["how"], atBeats: number): true {
  armed = null;
  ended = { how, atBeats };

  return true;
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
