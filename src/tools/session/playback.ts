// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { noteTransportStop } from "#src/tools/track/read/helpers/audio/listener-settling.ts";
import { focusSelect } from "#src/tools/session/helpers/focus-select.ts";
import { idOrPathRequired } from "#src/tools/shared/validation/id-validation.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { blankTargetIgnores } from "#src/tools/shared/validation/lists/target-lists.ts";
import {
  parsePlaybackCall,
  PLAY_SCENE,
  SESSION_CLIP_ACTIONS,
  STOP,
  WAIT_FOR_STOP,
  type PlaybackArgs,
  type PlaybackCall,
  type PlaybackResult,
  type PlaybackRun,
} from "./helpers/playback/playback-call.ts";
import { awaitLaunchWindow } from "./helpers/playback/synced-launch.ts";
import {
  type ArrangementEnd,
  planArrangementEnd,
} from "./helpers/playback/auto-stop/arrangement-end.ts";
import {
  armAutoStop,
  autoStopReport,
  awaitAutoStop,
  clearAutoStop,
  forgetEndedAutoStop,
} from "./helpers/playback/auto-stop/auto-stop.ts";
import {
  planPlayedEnd,
  readEndAfter,
  slotLaunches,
} from "./helpers/playback/auto-stop/end-after.ts";
import {
  type FiredSlot,
  sceneLaunches,
} from "./helpers/playback/auto-stop/played-time.ts";
import { runWrite } from "#src/tools/shared/write-pipeline/write-pipeline.ts";
import {
  type Call,
  type Done,
  type MaybePromise,
  type PipelineResult,
  type Target,
  type WriteSpec,
} from "#src/tools/shared/write-pipeline/write-pipeline-types.ts";
import {
  type RecordReport,
  armedTracks,
  endArrangementRecording,
  handlePlayArrangement,
  planArrangementTimeline,
  PLAY_ARRANGEMENT,
  readStartTime,
  refuseRecordWithCountIn,
  reportArrangementLoop,
  startArrangementRecording,
  writeArrangementTimeline,
  type TimelinePlan,
  type TimelineWrites,
} from "./helpers/playback/arrangement-playback.ts";
import {
  handlePlayScene,
  sceneToPlay,
  type PlaybackState,
} from "./helpers/playback/scene-playback.ts";
import {
  CLIPS_STOPPED,
  FIRE_ACTIONS,
  PLAY_SYNCED,
  syncedLaunchFor,
  syncReport,
  writeSessionClip,
  type ClipWriteState,
} from "./helpers/playback/session-clips/session-clip-writes.ts";
import {
  type ClipSlotEntry,
  fireTargets,
  type SlotPayload,
} from "./helpers/playback/session-clips/session-clip-targets.ts";
import {
  slotRecordLengths,
  slotRecordListArgs,
} from "./helpers/playback/session-clips/slot-recording.ts";

/** What the call shares between its hooks. */
interface PlaybackChecked extends PlaybackCall, ClipWriteState {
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
 * Unified control for all playback functionality in both Arrangement and Session views.
 * @param args - The parameters
 * @param args.action - Action to perform
 * @param args.startTime - Song position, bar|beat or `loc:<name>`
 * @param args.startLocator - Deprecated locator half of startTime
 * @param args.endTime - Where play-arrangement stops by itself, bar|beat or `loc:<name>`
 * @param args.endAfter - How long the play action plays before the transport stops
 * @param args.record - play-arrangement and play-session-clips record the armed tracks
 * @param args.slotRecordLength - How long each empty slot records
 * @param args.loop - Enable/disable arrangement loop
 * @param args.loopStart - Song position, bar|beat or `loc:<name>`
 * @param args.loopStartLocator - Deprecated locator half of loopStart
 * @param args.loopEnd - Song position, bar|beat or `loc:<name>`
 * @param args.loopEndLocator - Deprecated locator half of loopEnd
 * @param args.sceneIndex - Deprecated scene index for Session view operations
 * @param args.id - Comma-separated clip IDs for Session view operations
 * @param args.ids - Hidden alias for id
 * @param args.path - A scene "s<scene>", or comma-separated clip slots "t<track>/s<scene>"
 * @param args.paths - Hidden alias for path
 * @param args.slots - Deprecated comma-separated trackIndex/sceneIndex positions
 * @param args.focus - Switch to arrangement or session view based on action
 * @param ctx - Internal context object, for the request deadline
 * @returns Result with transport state; a promise when the call waits
 */
export function playback(
  args: PlaybackArgs &
    (
      | { action: typeof PLAY_SYNCED | typeof WAIT_FOR_STOP }
      | { endTime: string }
      | { endAfter: string }
    ),
  ctx?: Partial<ToolContext>,
): MaybePromise<PlaybackResult>;
/**
 * Every other action answers at once.
 * @param args - Tool arguments
 * @param ctx - Internal context object, for the request deadline
 * @returns Result with transport state
 */
export function playback(
  args?: PlaybackArgs,
  ctx?: Partial<ToolContext>,
): PlaybackResult;

/**
 * @param args - Tool arguments
 * @param ctx - Internal context object, for the request deadline
 * @returns Result with transport state, as a promise only when the call had
 *   to wait: a synced launch for its loop start, or a hold for the stop
 */
export function playback(
  args: PlaybackArgs = {},
  ctx: Partial<ToolContext> = {},
): MaybePromise<PlaybackResult> {
  const run: PlaybackRun = { args };

  const clip = runWrite(PLAYBACK_WRITE, run, ctx);

  // Only a call that has to wait awaits.
  return clip instanceof Promise
    ? clip.then((entries) => playbackResult(run, entries))
    : playbackResult(run, clip);
}

/**
 * @param run - The call, once it has run
 * @param clip - What the pipeline answered: an entry per clip slot named
 * @returns What the tool answers
 */
function playbackResult(
  run: PlaybackRun,
  clip: PipelineResult<ClipSlotEntry>,
): PlaybackResult {
  // Missing when the final step threw: leave out what only it can say.
  const { playing, startTime, recording, scene, sync, autoStop, loop } =
    run.outcome ?? {};

  return {
    ...(playing != null && { playing }),
    ...(startTime != null && { startTime }),
    ...recording,
    // Which scene fired, since a scene id or a clip in it can name it
    ...(scene && { scene }),
    ...(sync != null && { sync }),
    ...(autoStop != null && { autoStop }),
    // One entry per clip slot the call named, in the order it named them
    ...(Array.isArray(clip) && clip.length === 0 ? {} : { clip }),
    ...loop,
  };
}

const PLAYBACK_WRITE: WriteSpec<
  PlaybackRun,
  PlaybackCall,
  SlotPayload,
  PlaybackChecked,
  ClipSlotEntry
> = {
  tool: "ppal-playback",
  words: { rerun: "clip" },
  parse: parsePlaybackCall,
  lists: (call) => slotRecordListArgs(call.clips, call.slotRecordLength),
  targets: playbackTargets,
  check: checkPlayback,
  before: beforeTargets,
  write: writeSessionClip,
  // A synced launch's clip fires leave the Set alone; the fire says when it
  // wrote a launch quantization, which Live logs as an undo step.
  landingsChangeSet: ({ action }) => action !== PLAY_SYNCED,
  settle: settlePlayback,
};

// --- Helpers below main export ---

/**
 * The clip slots the action acts on: none for an action that acts on the
 * transport alone.
 * @param call - The call
 * @returns One target per clip slot named, in the order named
 * @throws Error when a clip action names no slot
 */
function playbackTargets(call: PlaybackCall): Array<Target<SlotPayload>> {
  if (!SESSION_CLIP_ACTIONS.includes(call.action)) {
    return [];
  }

  if (call.clips.length === 0) {
    throw new Error(idOrPathRequired("clip", call.action));
  }

  return FIRE_ACTIONS.includes(call.action)
    ? fireTargets(call.clips, call.record)
    : call.clips;
}

/**
 * Resolve the timeline, which reads Live but writes nothing, so a position or
 * loop bound that can't be read refuses the call whatever the action. So does
 * play-scene with no scene to fire, record with count-in on, and a
 * slotRecordLength or endAfter that can't be read. A synced launch also works
 * out here where the clips are to start, and refuses when it can't.
 * @param call - The call
 * @param targets - The clip slots the call acts on
 * @param shared - The call's shared state, for the request deadline
 * @param shared.ctx - The request's context
 * @returns The call with what the hooks share
 */
function checkPlayback(
  call: PlaybackCall,
  targets: Array<Target<SlotPayload>>,
  { ctx }: Call,
): PlaybackChecked {
  const liveSet = LiveAPI.from(livePath.liveSet);

  if (call.action === PLAY_SCENE) {
    sceneToPlay(call.sceneIndex);
  }

  const plan = planArrangementTimeline(liveSet, call.timeline);

  if (call.record) {
    refuseRecordWithCountIn(liveSet);
  }

  return {
    ...call,
    liveSet,
    ...(call.action === PLAY_SYNCED && {
      launch: syncedLaunchFor(liveSet, targets, ctx.deadline),
    }),
    recordLengths: slotRecordLengths(call.slotRecordLength, call.clips.length),
    endAfter: readEndAfter(call.run.args.endAfter),
    plan,
    ...(call.action === PLAY_ARRANGEMENT && {
      end: planArrangementEnd(liveSet, call.run.args.endTime, plan),
      ...(call.record && {
        recording: { record: true, armed: armedTracks(liveSet) },
      }),
    }),
    isPlayingBefore: false,
    writes: { wroteLoop: false },
    state: { isPlaying: false },
    stopped: new Set(),
  };
}

/**
 * Write the timeline and run the actions that take no clip slot, before any
 * slot is touched. The timeline goes first, except on stop: Live's own second
 * stop sends the start position to the top, wiping one written first.
 * @param checked - The checked call
 * @param call - The call's shared state
 * @returns Nothing, as a promise only when the call has to wait
 */
function beforeTargets(
  checked: PlaybackChecked,
  call: Call,
): MaybePromise<void> {
  const { action, liveSet, plan, sceneIndex, launch, endAfter } = checked;

  // Whatever runs next, the transport has moved on from the last stop.
  if (action !== WAIT_FOR_STOP) {
    forgetEndedAutoStop();
  }

  // Before the timeline write, so a take ends before anything moves. A call
  // that records already has its report.
  checked.recording ??= endArrangementRecording(liveSet, action, call.landed);
  checked.writes =
    action === STOP
      ? { wroteLoop: false }
      : writeArrangementTimeline(liveSet, plan, call.landed);

  // Read before the action: Live updates is_playing asynchronously, so an
  // action that starts or stops the transport can't read it after, and predicts
  // the new state instead. The playhead has the same problem, so it isn't
  // reported at all.
  checked.isPlayingBefore = (liveSet.getProperty("is_playing") as number) > 0;
  checked.state = { isPlaying: checked.isPlayingBefore };

  switch (action) {
    case PLAY_ARRANGEMENT:
      // A new play replaces a stop armed by an earlier one.
      clearAutoStop();
      checked.state = checked.record
        ? startArrangementRecording(liveSet, call.landed)
        : handlePlayArrangement(liveSet, call.landed);

      return holdForStop(checked, call, null);

    case PLAY_SCENE: {
      // Read before the fire. From a stopped transport, its start lands it.
      const launches =
        endAfter != null && sceneIndex != null && checked.isPlayingBefore
          ? sceneLaunches(sceneIndex)
          : null;

      checked.state = handlePlayScene(sceneIndex);
      call.landed("scene fired");

      return holdForStop(checked, call, launches);
    }

    case "stop-all-session-clips":
      // The transport/arrangement might still be playing, so isPlaying stays.
      liveSet.call("stop_all_clips");
      call.landed(CLIPS_STOPPED);
      break;

    case STOP:
      // The start position outlives the transport, so stopping puts it back
      // where the caller left it. A startTime this call carries is written
      // after this, and wins.
      clearAutoStop();
      checked.state = stopTransport(liveSet, call.landed);
      break;

    case WAIT_FOR_STOP:
      return awaitAutoStop(call.ctx.deadline);

    case PLAY_SYNCED:
      return launch && awaitLaunchWindow(liveSet, launch);

    default:
  }

  return undefined;
}

/**
 * Once every slot has had its turn: finish the transport, hold for an
 * endAfter stop, write the timeline a stop leaves for last, and gather what
 * the result reports.
 * @param done - What the call did
 * @param call - The call's shared state
 * @returns Nothing, as a promise only when the call holds
 */
function settlePlayback(
  done: Done<SlotPayload, PlaybackChecked, ClipSlotEntry>,
  call: Call,
): MaybePromise<void> {
  const { checked } = done;
  const { action, liveSet } = checked;

  if (!FIRE_ACTIONS.includes(action)) {
    reportPlayback(done, call, checked.state.isPlaying);

    return;
  }

  const fired = done.outcomes.filter((outcome) => outcome === "written");
  // Clips fired after the first are subject to launch quantization, so
  // restart the transport to keep them in sync. Not over a playing transport
  // for a synced launch, which must not restart what is playing, nor for a
  // recording call: the stop would end takes earlier calls started, and launch
  // quantization already lines the new ones up.
  const restarts =
    fired.length > 1 &&
    !(checked.isPlayingBefore && (action === PLAY_SYNCED || checked.record));

  if (restarts) {
    stopTransport(liveSet, call.landed);
    liveSet.call("start_playing");
  }

  // Nothing fired leaves the transport where it was: no launch, nothing to stop.
  const isPlaying = fired.length > 0 || checked.isPlayingBefore;
  const hold =
    fired.length > 0 && checked.endAfter != null
      ? holdForStop(
          checked,
          call,
          checked.isPlayingBefore && !restarts
            ? slotLaunches(done.targets, done.outcomes)
            : null,
        )
      : undefined;

  const report = (): void => reportPlayback(done, call, isPlaying);

  return hold instanceof Promise ? hold.then(report) : report();
}

/**
 * Arm the call's endTime or endAfter stop, and hold for it.
 * @param checked - The checked call
 * @param call - The call's shared state
 * @param launches - endAfter: the fired slots its count waits for, or null
 *   when the call started the transport
 * @returns Nothing, as a promise only when the call holds
 */
function holdForStop(
  checked: PlaybackChecked,
  call: Call,
  launches: FiredSlot[] | null,
): MaybePromise<void> {
  const { end, endAfter, liveSet, plan } = checked;

  if (end != null) {
    armAutoStop(end);
  } else if (endAfter != null) {
    armAutoStop(
      planPlayedEnd(liveSet, endAfter, plan.startTimeBeats, launches),
    );
  } else {
    return;
  }

  checked.stopArmed = true;

  return awaitAutoStop(call.ctx.deadline);
}

/**
 * Gather what the result reports, once the action and any hold are over.
 * @param done - What the call did
 * @param call - The call's shared state
 * @param isPlaying - Whether the transport plays, as the action left it
 */
function reportPlayback(
  done: Done<SlotPayload, PlaybackChecked, ClipSlotEntry>,
  call: Call,
  isPlaying: boolean,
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

  // Read after any hold, so it says how the stop stands now. Only this call's
  // own stop: one that armed nothing must not report an earlier call's.
  const waitsForStop = checked.stopArmed === true || action === WAIT_FOR_STOP;
  const stop = waitsForStop ? autoStopReport(liveSet) : null;

  checked.run.outcome = {
    // A hold outlasts Live's lag in is_playing, so it is read, not predicted.
    playing:
      stop?.playing ??
      (waitsForStop
        ? (liveSet.getProperty("is_playing") as number) > 0
        : isPlaying),
    startTime,
    recording: checked.recording,
    scene: checked.state.scene,
    sync: syncReport(checked),
    autoStop: stop?.line ?? noStopLine(checked),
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

/**
 * Stop the transport without letting it move the arrangement start position.
 * @param liveSet - LiveAPI instance for live_set
 * @param landed - Records what has changed Live, for an error later in the call
 * @returns Updated playback state
 */
function stopTransport(
  liveSet: LiveAPI,
  landed: (phrase: string) => void,
): PlaybackState {
  const startTimeBeats = liveSet.getProperty("start_time") as number;

  liveSet.call("stop_playing");
  noteTransportStop();
  landed("transport stopped");
  liveSet.set("start_time", startTimeBeats);

  return { isPlaying: false };
}
