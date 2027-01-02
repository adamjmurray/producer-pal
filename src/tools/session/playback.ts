// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { idOrPathRequired } from "#src/tools/shared/validation/id-validation.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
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
import {
  type PlaybackChecked,
  readTimeline,
  reportPlayback,
} from "./helpers/playback/playback-report.ts";
import { awaitLaunchWindow } from "./helpers/playback/synced-launch.ts";
import { planArrangementEnd } from "./helpers/playback/auto-stop/arrangement-end.ts";
import {
  armAutoStop,
  armedAutoStop,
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
  endArrangementRecording,
  handlePlayArrangement,
  isArrangementRecordOn,
  planArrangementTimeline,
  PLAY_ARRANGEMENT,
  planRecording,
  refuseRecordWithCountIn,
  startArrangementRecording,
  writeArrangementTimeline,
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
  writeSessionClip,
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
      | { action: typeof PLAY_SYNCED | typeof STOP | typeof WAIT_FOR_STOP }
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
 *   to wait: a synced launch for its loop start, a hold for the stop, or a
 *   PPal Analyzer to save what it measured before the stop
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
  const {
    playing,
    startTime,
    recording,
    scene,
    sync,
    autoStop,
    analyzers,
    loop,
  } = run.outcome ?? {};

  return {
    ...(playing != null && { playing }),
    ...(startTime != null && { startTime }),
    ...recording,
    // Which scene fired, since a scene id or a clip in it can name it
    ...(scene && { scene }),
    ...(sync != null && { sync }),
    ...(autoStop != null && { autoStop }),
    ...(analyzers != null && { analyzers }),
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
      ...(call.record && { recording: planRecording(liveSet) }),
    }),
    isPlayingBefore: false,
    isTakeRunning: false,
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

  // Before the timeline write, so a take ends before anything moves. A call
  // that records already has its report.
  checked.recording ??= endArrangementRecording(liveSet, action, call.landed);
  checked.writes =
    action === STOP
      ? { wroteLoop: false }
      : writeArrangementTimeline(
          liveSet,
          plan,
          call.landed,
          checked.recording?.record && {
            armed: checked.recording.armed,
            silenceWavPath: call.ctx.silenceWavPath,
          },
        );

  // Whatever runs next, the transport has moved on from the last stop. After
  // the timeline write, which can refuse a recording.
  if (action !== WAIT_FOR_STOP) {
    forgetEndedAutoStop();
  }

  // Read before the action: Live updates is_playing asynchronously, so an
  // action that starts the transport can't read it after, and predicts the new
  // state instead. A stop reads it once Live has caught up (reportPlayback). The
  // playhead has the same problem, so it isn't reported at all.
  checked.isPlayingBefore = (liveSet.getProperty("is_playing") as number) > 0;
  checked.isTakeRunning =
    checked.isPlayingBefore && isArrangementRecordOn(liveSet);
  checked.state = { isPlaying: checked.isPlayingBefore };

  switch (action) {
    case PLAY_ARRANGEMENT:
      // A new play replaces a stop armed by an earlier one.
      clearAutoStop();
      checked.state = checked.recording?.record
        ? startArrangementRecording(liveSet, checked.recording, call.landed)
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
      clearAutoStop(true);
      checked.state = stopTransport(liveSet, call.landed);
      break;

    case WAIT_FOR_STOP:
      checked.heldStop = armedAutoStop() ?? undefined;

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
    return reportPlayback(done, call, checked.state.isPlaying);
  }

  const fired = done.outcomes.filter((outcome) => outcome === "written");
  // Clips fired after the first are subject to launch quantization, so
  // restart the transport to keep them in sync. Not over a playing transport
  // for a synced launch, which must not restart what is playing, nor for a
  // recording call or during an arrangement take: the stop would end the takes
  // already running, so launch quantization lines the new clips up instead.
  const restarts =
    fired.length > 1 &&
    !checked.isTakeRunning &&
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

  const report = (): MaybePromise<void> =>
    reportPlayback(done, call, isPlaying);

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
    checked.heldStop = armAutoStop(end);
  } else if (endAfter != null) {
    checked.heldStop = armAutoStop(
      planPlayedEnd(liveSet, endAfter, plan.startTimeBeats, launches),
    );
  } else {
    return;
  }

  checked.timelineReport = readTimeline(checked);

  return awaitAutoStop(call.ctx.deadline);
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
  landed("transport stopped");
  liveSet.set("start_time", startTimeBeats);

  return { isPlaying: false };
}
