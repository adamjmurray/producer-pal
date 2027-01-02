// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { focusSelect } from "#src/tools/session/helpers/focus-select.ts";
import { blankTargetIgnores } from "#src/tools/shared/validation/lists/target-lists.ts";
import {
  type Call,
  type Done,
  type MaybePromise,
} from "#src/tools/shared/write-pipeline/write-pipeline-types.ts";
import { awaitAnalyzers } from "#src/tools/track/read/helpers/audio/analyzer-settling.ts";
import {
  PLAY_ARRANGEMENT,
  readStartTime,
  type RecordReport,
  reportArrangementLoop,
  type TimelinePlan,
  type TimelineWrites,
  writeArrangementTimeline,
} from "./arrangement-playback.ts";
import { type ArrangementEnd } from "./auto-stop/arrangement-end.ts";
import {
  type ArmedStop,
  armedAutoStop,
  autoStopLandedAt,
  autoStopLine,
} from "./auto-stop/auto-stop.ts";
import {
  PLAY_SCENE,
  type PlaybackCall,
  STOP,
  WAIT_FOR_STOP,
} from "./playback-call.ts";
import { playingAgain } from "./playing-again.ts";
import { type PlaybackState } from "./scene-playback.ts";
import {
  type ClipSlotEntry,
  type SlotPayload,
} from "./session-clips/session-clip-targets.ts";
import {
  type ClipWriteState,
  FIRE_ACTIONS,
  syncReport,
} from "./session-clips/session-clip-writes.ts";

/** What the call shares between its hooks. */
export interface PlaybackChecked extends PlaybackCall, ClipWriteState {
  liveSet: LiveAPI;
  /** Read before the action: Live updates is_playing asynchronously */
  isPlayingBefore: boolean;
  /** An arrangement take was running before the action, which a stop would end */
  isTakeRunning: boolean;
  /** The timeline, resolved before anything was written */
  plan: TimelinePlan;
  /** Where a play-arrangement stops by itself, when it says */
  end?: ArrangementEnd;
  /**
   * The armed stop the call holds for: its own endTime or endAfter, or the one
   * wait-for-stop found
   */
  heldStop?: ArmedStop;
  /** The timeline as a call that holds left it, read before the hold */
  timelineReport?: TimelineReport;
  /** play-arrangement: what it records, or that it ended a recording */
  recording?: RecordReport;
  writes: TimelineWrites;
  state: PlaybackState;
}

/** What the result says of the arrangement timeline. */
interface TimelineReport {
  startTime?: string;
  loop: ReturnType<typeof reportArrangementLoop>;
}

/**
 * Read back what the call left the arrangement timeline at. A call that holds
 * reads it first: a stop that ends the hold can move the start position or loop.
 * @param checked - The checked call
 * @returns The start position and loop to report
 */
export function readTimeline(checked: PlaybackChecked): TimelineReport {
  const { action, liveSet, timeline, writes } = checked;

  return {
    // Where the next play begins. Not the playhead: writing this leaves the
    // playhead where it was, and starting playback jumps it here.
    startTime: readStartTime(liveSet, action, {
      ...writes,
      startTime: timeline.startTime,
    }),
    loop: reportArrangementLoop(liveSet, action, timeline, writes.wroteLoop),
  };
}

/**
 * Report the call. One that stopped the transport first waits for the PPal
 * Analyzers to save their last bar, so whatever the queue holds behind it finds
 * the bars of this play. Live playing again ends the wait.
 * @param done - What the call did
 * @param call - The call's shared state
 * @param isPlaying - Whether the transport plays, as the action left it
 * @returns Nothing, as a promise only when it waits
 */
export function reportPlayback(
  done: Done<SlotPayload, PlaybackChecked, ClipSlotEntry>,
  call: Call,
  isPlaying: boolean,
): MaybePromise<void> {
  const { checked } = done;
  const { action, heldStop, liveSet } = checked;
  const forStop = waitsForStop(checked);
  const landedAt = forStop ? autoStopLandedAt(heldStop) : null;
  // Before the analyzer wait: a stop that runs during it clears how the last
  // armed stop ended, which wait-for-stop repeats.
  const stopLine =
    (forStop ? autoStopLine(liveSet, heldStop) : null) ?? noStopLine(checked);
  const stoppedAt = action === STOP ? Date.now() : landedAt;
  const replayed = stoppedAt == null ? null : playingAgain(liveSet, stoppedAt);
  const waited = replayed == null || awaitAnalyzers(replayed);

  // A hold outlasts Live's lag in is_playing, so it is read, not predicted. A
  // stop still armed can be moments from its start, which Live answers late on.
  const playingNow = (): boolean =>
    forStop
      ? (heldStop != null && heldStop === armedAutoStop()) ||
        (liveSet.getProperty("is_playing") as number) > 0
      : isPlaying;
  const report = (measured: boolean): void =>
    gatherReport(done, call, {
      playing: replayed?.() ?? playingNow(),
      measured,
      stopLine,
    });

  return waited instanceof Promise ? waited.then(report) : report(waited);
}

// --- Helpers below main export ---

/**
 * @param checked - The checked call
 * @param checked.action - Its action
 * @param checked.heldStop - The armed stop it held for
 * @returns Whether the call answers for an armed stop. A play only for its own:
 *   one that armed nothing must not report an earlier call's.
 */
function waitsForStop({ action, heldStop }: PlaybackChecked): boolean {
  return heldStop != null || action === WAIT_FOR_STOP;
}

/**
 * Gather what the result reports, once the action and any hold are over.
 * @param done - What the call did
 * @param call - The call's shared state
 * @param now - How things stand
 * @param now.playing - Whether the transport plays
 * @param now.measured - Whether the PPal Analyzers are done with what they measured
 * @param now.stopLine - What to say of the armed stop, if anything
 */
function gatherReport(
  done: Done<SlotPayload, PlaybackChecked, ClipSlotEntry>,
  call: Call,
  {
    playing,
    measured,
    stopLine,
  }: { playing: boolean; measured: boolean; stopLine: string | undefined },
): void {
  const { checked } = done;
  const { action, liveSet, plan, sceneIndex } = checked;

  if (action === STOP) {
    checked.writes = writeArrangementTimeline(liveSet, plan, call.landed);
  }

  // Said once the action ran: it claims what the call did.
  for (const { param, why } of blankTargetIgnores(
    checked.sent,
    sceneIndex == null ? "clips" : "scene",
    sceneIndex == null ? done.targets.length : 1,
  )) {
    call.ignored(param, why);
  }

  const { startTime, loop } = checked.timelineReport ?? readTimeline(checked);

  handleFocus(action, checked.focus);

  checked.run.outcome = {
    playing,
    startTime,
    recording: checked.recording,
    scene: checked.state.scene,
    sync: syncReport(checked),
    autoStop: stopLine,
    // Playing again, by hand, an analyzer is busy with that play, not this one.
    analyzers:
      measured || playing
        ? undefined
        : "still measuring: the last bar can read as an earlier play",
    loop,
  };
}

/**
 * @param checked - The checked call
 * @param checked.action - Its action
 * @param checked.end - Where it stops by itself, when it says
 * @param checked.endAfter - How long it plays, when it says
 * @param checked.heldStop - The armed stop it held for
 * @returns What to say when no stop is armed or has ended, if anything
 */
function noStopLine({
  action,
  end,
  endAfter,
  heldStop,
}: PlaybackChecked): string | undefined {
  // A stop that ended says how, so one that didn't was dropped by another call.
  if (heldStop != null) {
    return "cancelled by another playback call";
  }

  if (action === WAIT_FOR_STOP) {
    return "no stop armed";
  }

  return end == null && endAfter == null
    ? undefined
    : "no stop armed: nothing fired";
}

/**
 * Handle focus (view switching) if requested. A failed switch warns: the
 * transport has already changed, and the result must still say so.
 * @param action - The playback action
 * @param focus - Whether to focus
 */
function handleFocus(action: string, focus?: boolean): void {
  if (!focus) {
    return;
  }

  if (action === PLAY_ARRANGEMENT) {
    focusSelect({ view: "arrangement" });
  } else if (action === PLAY_SCENE || FIRE_ACTIONS.includes(action)) {
    focusSelect({ view: "session" });
  }
}
