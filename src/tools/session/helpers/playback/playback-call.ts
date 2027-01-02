// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type TargetParams } from "#src/tools/shared/validation/lists/target-lists.ts";
import {
  type PipelineResult,
  type Target,
} from "#src/tools/shared/write-pipeline/write-pipeline-types.ts";
import {
  type ArmedTrack,
  foldLocatorParams,
  PLAY_ARRANGEMENT,
  type ArrangementParams,
  type RecordReport,
  type reportArrangementLoop,
} from "./arrangement-playback.ts";
import {
  actionReadsTimeline,
  refusePlaybackParamsOutsideAction,
} from "./playback-action-params.ts";
import { refuseEndTimeWithEndAfter } from "./auto-stop/end-after.ts";
import { resolvePlaybackTarget } from "./playback-target.ts";
import { type FiredScene } from "./scene-playback.ts";
import { type PlayingSessionClip } from "./session-clips/playing-session-clips.ts";
import { FIRE_ACTIONS } from "./session-clips/session-clip-writes.ts";
import { refuseSlotRecordLengthWithoutRecord } from "./session-clips/slot-recording.ts";
import {
  type ClipSlotEntry,
  type SlotPayload,
} from "./session-clips/session-clip-targets.ts";

export const PLAY_SCENE = "play-scene";
export const STOP = "stop";
export const WAIT_FOR_STOP = "wait-for-stop";
export const SESSION_CLIP_ACTIONS = [...FIRE_ACTIONS, "stop-session-clips"];

const ACTIONS = new Set([
  PLAY_ARRANGEMENT,
  "update-arrangement",
  PLAY_SCENE,
  "stop-all-session-clips",
  STOP,
  WAIT_FOR_STOP,
  ...SESSION_CLIP_ACTIONS,
]);

/**
 * Read the call, refusing one that is malformed before anything is written.
 * @param run - The call
 * @returns The call, with its targets and timeline resolved
 */
export function parsePlaybackCall(run: PlaybackRun): PlaybackCall {
  const { args } = run;
  const { action } = args;

  if (!action) {
    throw new Error("action is required");
  }

  refusePlaybackParamsOutsideAction(action, args);
  refuseSlotRecordLengthWithoutRecord(args);
  refuseEndTimeWithEndAfter(args);

  const { sceneIndex, clips } = resolvePlaybackTarget(action, args);

  const timeline = foldLocatorParams(
    actionReadsTimeline(action)
      ? {
          startTime: args.startTime,
          startLocator: args.startLocator,
          loop: args.loop,
          loopStart: args.loopStart,
          loopStartLocator: args.loopStartLocator,
          loopEnd: args.loopEnd,
          loopEndLocator: args.loopEndLocator,
        }
      : {},
  );

  if (!ACTIONS.has(action)) {
    throw new Error(`unknown action "${action}"`);
  }

  return {
    run,
    action,
    timeline,
    sceneIndex,
    clips,
    record: args.record === true,
    slotRecordLength: args.slotRecordLength,
    sent: { id: args.id, ids: args.ids, path: args.path, paths: args.paths },
    focus: args.focus,
  };
}

export interface PlaybackArgs {
  action?: string;
  startTime?: string;
  startLocator?: string;
  endTime?: string;
  endAfter?: string;
  record?: boolean;
  slotRecordLength?: string;
  loop?: boolean;
  loopStart?: string;
  loopStartLocator?: string;
  loopEnd?: string;
  loopEndLocator?: string;
  sceneIndex?: number;
  id?: string;
  /** Hidden alias for id */
  ids?: string;
  path?: string;
  /** Hidden alias for path */
  paths?: string;
  slots?: string;
  focus?: boolean;
}

export interface PlaybackResult {
  /** Absent when the final step failed: the call can't say what is playing */
  playing?: boolean;
  startTime?: string;
  /** play-arrangement: true when it records, false when it ended a recording */
  record?: boolean;
  /** With record: the tracks it records */
  armed?: ArmedTrack[];
  /** With record: the session clips it stopped, when any were playing */
  stoppedSessionClips?: PlayingSessionClip[];
  loop?: boolean;
  loopStart?: string;
  loopEnd?: string;
  scene?: FiredScene;
  /** play-session-clips-synced: when the clips start, or why they aren't synced */
  sync?: string;
  /** With endTime or endAfter, wait-for-stop: how the stop stands */
  autoStop?: string;
  /** Only when a PPal Listener didn't finish measuring in time */
  analyzers?: string;
  /** One entry per clip slot named, in order; a lone one is unwrapped */
  clip?: PipelineResult<ClipSlotEntry>;
}

/** What the hooks learn about the call as a whole, for the result. */
export interface PlaybackOutcome {
  playing: boolean;
  startTime?: string;
  recording?: RecordReport;
  scene?: FiredScene;
  sync?: string;
  autoStop?: string;
  analyzers?: string;
  loop: ReturnType<typeof reportArrangementLoop>;
}

/** The call, and the place its hooks leave what the result reports. */
export interface PlaybackRun {
  args: PlaybackArgs;
  /** Set only once the final step finishes; until then there is nothing true to report */
  outcome?: PlaybackOutcome;
}

/** The call, read once. */
export interface PlaybackCall {
  run: PlaybackRun;
  action: string;
  /** The timeline params, with locators already folded in */
  timeline: ArrangementParams;
  sceneIndex: number | null;
  clips: Array<Target<SlotPayload>>;
  /** play-arrangement records into the arrangement; play-session-clips into empty slots */
  record: boolean;
  /** play-session-clips: how long each empty slot records, as sent */
  slotRecordLength?: string;
  /** The target params as sent, for a blank one to be reported */
  sent: TargetParams;
  focus?: boolean;
}
