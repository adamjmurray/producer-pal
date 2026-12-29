// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { focusSelect } from "#src/tools/session/helpers/focus-select.ts";
import { blankTargetIgnores } from "#src/tools/shared/validation/lists/target-lists.ts";
import {
  type Call,
  type Done,
  type MaybePromise,
} from "#src/tools/shared/write-pipeline/write-pipeline-types.ts";
import { awaitListeners } from "#src/tools/track/read/helpers/audio/listener-settling.ts";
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
  autoStopArmed,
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
  /** The timeline, resolved before anything was written */
  plan: TimelinePlan;
  /** Where a play-arrangement stops by itself, when it says */
  end?: ArrangementEnd;
  /** Whether the call armed its endTime or endAfter stop */
  stopArmed?: boolean;
  /** play-arrangement: what it records, or that it ended a recording */
  recording?: RecordReport;
  writes: TimelineWrites;
  state: PlaybackState;
}

/**
 * Report the call. One that stopped the transport first waits for the PPal
 * Listeners to save their last bar, so whatever the queue holds behind it finds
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
  const { action, liveSet } = checked;
  const forStop = waitsForStop(checked);
  const landedAt = forStop ? autoStopLandedAt() : null;
  const stoppedAt = action === STOP ? Date.now() : landedAt;
  const replayed = stoppedAt == null ? null : playingAgain(liveSet, stoppedAt);
  const waited = replayed == null || awaitListeners(replayed);

  // A hold outlasts Live's lag in is_playing, so it is read, not predicted. A
  // stop still armed can be moments from its start, which Live answers late on.
  const playingNow = (): boolean =>
    forStop
      ? autoStopArmed() || (liveSet.getProperty("is_playing") as number) > 0
      : isPlaying;
  const report = (measured: boolean): void =>
    gatherReport(done, call, replayed?.() ?? playingNow(), measured);

  return waited instanceof Promise ? waited.then(report) : report(waited);
}

// --- Helpers below main export ---

/**
 * @param checked - The checked call
 * @param checked.action - Its action
 * @param checked.stopArmed - Whether it armed its stop
 * @returns Whether the call answers for an armed stop. Only its own: one that
 *   armed nothing must not report an earlier call's.
 */
function waitsForStop({ action, stopArmed }: PlaybackChecked): boolean {
  return stopArmed === true || action === WAIT_FOR_STOP;
}

/**
 * Gather what the result reports, once the action and any hold are over.
 * @param done - What the call did
 * @param call - The call's shared state
 * @param playing - Whether the transport plays
 * @param measured - Whether the PPal Listeners are done with what they heard
 */
function gatherReport(
  done: Done<SlotPayload, PlaybackChecked, ClipSlotEntry>,
  call: Call,
  playing: boolean,
  measured: boolean,
): void {
  const { checked } = done;
  const { action, liveSet, plan, timeline, sceneIndex } = checked;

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

  // Where the next play begins. Not the playhead: writing this leaves the
  // playhead where it was, and starting playback jumps it here.
  const startTime = readStartTime(liveSet, action, {
    ...checked.writes,
    startTime: timeline.startTime,
  });

  handleFocus(action, checked.focus);

  // Read after any hold, so it says how the stop stands now.
  const stopLine = waitsForStop(checked) ? autoStopLine(liveSet) : null;

  checked.run.outcome = {
    playing,
    startTime,
    recording: checked.recording,
    scene: checked.state.scene,
    sync: syncReport(checked),
    autoStop: stopLine ?? noStopLine(checked),
    // Playing again, by hand, a listener is busy with that play, not this one.
    listeners:
      measured || playing
        ? undefined
        : "still measuring: the last bar can read as an earlier play",
    loop: reportArrangementLoop(
      liveSet,
      action,
      timeline,
      checked.writes.wroteLoop,
    ),
  };
}

/**
 * @param checked - The checked call
 * @param checked.action - Its action
 * @param checked.end - Where it stops by itself, when it says
 * @param checked.endAfter - How long it plays, when it says
 * @param checked.stopArmed - Whether it armed its stop
 * @returns What to say when no stop is armed or has ended, if anything
 */
function noStopLine({
  action,
  end,
  endAfter,
  stopArmed,
}: PlaybackChecked): string | undefined {
  if (action === WAIT_FOR_STOP) {
    return "no stop armed";
  }

  if (end == null && endAfter == null) {
    return undefined;
  }

  // Only another playback call drops a stop while this one holds for it.
  return stopArmed
    ? "cancelled by another playback call"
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
