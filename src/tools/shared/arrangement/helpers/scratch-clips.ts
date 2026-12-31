// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Temp and scratch clips: short-lived clips made to trim arrangement clips or
 * to get an audio clip of a chosen length, then removed.
 */

import { assertDefined, errorMessage } from "#src/shared/error-message.ts";
import { emitWarning } from "#src/shared/max/v8-max-console.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { requireCreatedClip } from "#src/tools/clip/helpers/clip-results.ts";
import { toLiveApiId } from "#src/tools/shared/helpers/live-api-values.ts";
import { pathPrefix } from "#src/tools/shared/validation/object-path-for-api.ts";
import { markSetChanged } from "#src/tools/shared/write-pipeline/set-changed.ts";
import { clipFromDuplicateResult } from "./arrangement-duplicate-result.ts";
import { type LaneView } from "./arrangement-lane-view.ts";
import { type ClipReporter } from "./clip-reporter.ts";

/**
 * How far past a working copy's end {@link trimHoldingCopyEnd} reaches. Shorter
 * than the gap a split leaves between its working copies.
 */
const HOLDING_TRIM_OVERSHOOT_BEATS = 1;

/** What the temp and scratch clip helpers, and the writes that use them, need. */
export interface ScratchClipContext {
  /** Path to silence WAV file for audio clip operations */
  silenceWavPath: string;
  /**
   * Absolute timestamp the request must finish by, from computeLoopDeadline.
   * Long runs check it so they stop and report what they placed, instead of
   * running past the Node-side timeout that replaces the whole response with
   * an error. Undefined/null means no deadline.
   */
  deadline?: number | null;
  /** Where to say what happened to a clip; unset drops the report. */
  reportClip?: ClipReporter;
  /** What is on the arrangement lanes, kept true by every write that has this. */
  lanes?: LaneView;
  /** Where to say a scratch clip or scene couldn't be removed; unset warns. */
  reportScratch?: (message: string) => void;
}

export interface SessionClipResult {
  clip: LiveAPI;
  slot: LiveAPI;
  /** The scene made to hold the clip, when the last one wasn't empty. Take it
   * out with {@link removeSessionClip}, or it stays in the Set. */
  sceneId?: string;
}

/** An empty clip slot on a track, for a scratch clip. */
export interface ScratchSessionSlot {
  slot: LiveAPI;
  trackIndex: number;
  sceneIndex: number;
  /** The scene made to hold the clip, when the last one wasn't empty. Take it
   * out with {@link removeSessionClip}, or it stays in the Set. */
  sceneId?: string;
}

/**
 * Finds the clip slot a scratch session clip goes in: the track's slot in the
 * last scene when that scene is empty, otherwise one in a scene made for it.
 * If it throws after making a scene, the scene is removed first.
 *
 * @param track - LiveAPI track instance
 * @param report - Where to say a scene that couldn't be removed after a throw;
 *   unset warns
 * @returns The slot, and the scene made for it when the last one wasn't empty
 */
export function openScratchSlot(
  track: LiveAPI,
  report?: (message: string) => void,
): ScratchSessionSlot {
  const liveSet = LiveAPI.from(livePath.liveSet);
  let sceneIds = liveSet.getChildIds("scenes");
  const lastSceneId = assertDefined(sceneIds.at(-1), "last scene ID");
  const lastScene = LiveAPI.from(lastSceneId);

  // Check if last scene is empty, if not create a new one
  const isEmpty = lastScene.getProperty("is_empty") === 1;
  let workingSceneId = lastSceneId;

  if (!isEmpty) {
    const newSceneResult = liveSet.call("create_scene", sceneIds.length) as
      | string[]
      | string;

    // LiveAPI.call returns an array like ["id", "833"], join it with space to match getChildIds format
    workingSceneId = Array.isArray(newSceneResult)
      ? newSceneResult.join(" ")
      : newSceneResult;
  }

  try {
    if (!isEmpty) {
      // Refresh scene IDs after creating new scene
      sceneIds = liveSet.getChildIds("scenes");
    }

    // Get track index to find corresponding clip slot
    const trackIndex = track.trackIndex as number;
    const sceneIndex = sceneIds.indexOf(workingSceneId);

    return {
      slot: LiveAPI.from(livePath.track(trackIndex).clipSlot(sceneIndex)),
      trackIndex,
      sceneIndex,
      ...(isEmpty ? {} : { sceneId: workingSceneId }),
    };
  } catch (error) {
    // Nothing returns the scene to the caller, so it goes now.
    if (!isEmpty) {
      removeScratchScene(workingSceneId, reporter(report));
    }

    throw error;
  }
}

/**
 * Creates an audio clip in session view with controlled length.
 * Uses session view because create_audio_clip in arrangement doesn't support length control.
 * If it throws, what it made (the clip, the scene) is removed first.
 *
 * @param track - LiveAPI track instance
 * @param targetLength - Desired clip length in beats
 * @param audioFilePath - Path to audio WAV file (can be silence.wav or actual audio)
 * @param report - Where to say what couldn't be removed after a throw, in the
 *   caller's entry; unset warns
 * @returns The created clip and slot in session view, and the scene made for
 *   them when the last one wasn't empty
 */
export function createAudioClipInSession(
  track: LiveAPI,
  targetLength: number,
  audioFilePath: string,
  report?: (message: string) => void,
): SessionClipResult {
  const opened = openScratchSlot(track, report);
  const { slot, trackIndex, sceneIndex, sceneId } = opened;

  try {
    // create_audio_clip requires a file path
    slot.call("create_audio_clip", audioFilePath);

    // Get the created clip by reconstructing the path
    const clip = LiveAPI.from(
      livePath.track(trackIndex).clipSlot(sceneIndex).clip(),
    );

    // Enable warping and looping, then set length via loop_end
    clip.set("warping", 1);
    clip.set("looping", 1);
    clip.set("loop_end", targetLength);

    // Return both clip and slot for cleanup
    return { clip, slot, ...(sceneId != null && { sceneId }) };
  } catch (error) {
    // Nothing returns the session to the caller, so it goes now. A clip is
    // deleted only if one was made: Live refusing the create made none. If
    // that can't be read, try the delete: removeSessionClip never throws.
    if (clipMayExist(slot)) {
      removeSessionClip(opened, report);
    } else if (sceneId != null) {
      removeScratchScene(sceneId, reporter(report));
    }

    throw error;
  }
}

/**
 * Removes what {@link createAudioClipInSession} made: the clip, and the scene
 * made for it. Never throws, so it can sit in a `finally` without hiding the
 * failure it follows. What stays behind is said through `report`.
 * @param session - What createAudioClipInSession returned
 * @param report - Where to say what couldn't be removed, in the caller's
 *   entry; unset warns, for a caller with no entry to put it on
 */
export function removeSessionClip(
  session: Pick<SessionClipResult, "slot" | "sceneId">,
  report?: (message: string) => void,
): void {
  const say = reporter(report);

  try {
    session.slot.call("delete_clip");
  } catch (error) {
    say(`couldn't remove the scratch session clip (${errorMessage(error)})`);

    // Removing the scene below takes the clip; with no scene, it stays.
    if (session.sceneId == null) {
      markSetChanged();
    }
  }

  // Tried even when the clip stayed: removing the scene takes its clips too.
  if (session.sceneId != null) {
    removeScratchScene(session.sceneId, say);
  }
}

/**
 * Deletes a temp arrangement clip. Never throws, so it can sit in a `finally`
 * without hiding the failure it follows. A clip Live won't delete is said
 * through `report`.
 * @param track - The track the clip is on
 * @param clipId - The temp clip's ID
 * @param report - Where to say it couldn't be removed; unset warns
 */
export function removeTempArrangementClip(
  track: LiveAPI,
  clipId: string,
  report?: (message: string) => void,
): void {
  try {
    track.call("delete_clip", toLiveApiId(clipId));
  } catch (error) {
    markSetChanged();
    reporter(report)(
      `couldn't remove the temp arrangement clip (${errorMessage(error)})`,
    );
  }
}

/**
 * Creates and immediately deletes a temp clip at a position.
 * Used to trim adjacent clips via Ableton's overlap behavior.
 * For MIDI: creates directly in arrangement. For audio: creates in session then duplicates.
 * @param track - LiveAPI track instance
 * @param position - Position to create temp clip at
 * @param length - Length of temp clip in beats
 * @param isMidiClip - Whether the track is MIDI (true) or audio (false)
 * @param context - Context object with silenceWavPath for audio clips
 * @param removeTemp - Deletes the temp clip by id; by default a refused delete
 *   throws
 */
export function createAndDeleteTempClip(
  track: LiveAPI,
  position: number,
  length: number,
  isMidiClip: boolean,
  context: ScratchClipContext,
  removeTemp: (id: string) => void = (id) =>
    track.call("delete_clip", toLiveApiId(id)),
): void {
  // The temp clip is gone by the time anything looks, so say what it trimmed.
  context.lanes?.wroteOnTrack(track, position, position + length);

  if (isMidiClip) {
    const tempResult = track.call("create_midi_clip", position, length) as [
      string,
      string | number,
    ];
    const tempClip = requireCreatedClip(
      LiveAPI.from(tempResult),
      pathPrefix(track),
    );

    removeTemp(tempClip.id);

    return;
  }

  // An audio track takes no MIDI clip, and an audio clip can't be made at a
  // chosen length in place: copy a silent Session clip of that length instead.
  const session = createAudioClipInSession(
    track,
    length,
    context.silenceWavPath,
    context.reportScratch,
  );
  let tempClipId: string | undefined;

  // The scratch clips go whether or not the copy landed: a throw would
  // otherwise leave them in the Set with nothing to say so.
  try {
    tempClipId = clipFromDuplicateResult(
      track.call(
        "duplicate_clip_to_arrangement",
        toLiveApiId(session.clip.id),
        position,
      ),
    ).id;
  } finally {
    removeSessionClip(session, context.reportScratch);
  }

  removeTemp(tempClipId);
}

/**
 * Cuts the end off a working copy in the holding area. Live rounds clip times,
 * so a temp clip ending exactly where the copy does can stop a hair short and
 * leave that hair as a clip of its own: this one reaches past the copy's end.
 * Only for the holding area, where nothing sits there. Anywhere else it would
 * cut into the next clip.
 * @param track - LiveAPI track instance
 * @param from - Where the copy is to end, in beats
 * @param copyEnd - Where it ends now, in beats
 * @param isMidiClip - Whether the track is MIDI (true) or audio (false)
 * @param context - Context object with silenceWavPath for audio clips
 */
export function trimHoldingCopyEnd(
  track: LiveAPI,
  from: number,
  copyEnd: number,
  isMidiClip: boolean,
  context: ScratchClipContext,
): void {
  createAndDeleteTempClip(
    track,
    from,
    copyEnd - from + HOLDING_TRIM_OVERSHOOT_BEATS,
    isMidiClip,
    context,
  );
}

// --- Helpers below main exports ---

/**
 * @param report - Where the caller says things, if it has somewhere
 * @returns `report`, or a console warning for a caller with no entry
 */
function reporter(
  report?: (message: string) => void,
): (message: string) => void {
  return report ?? ((message: string) => emitWarning(message));
}

/**
 * Deletes a scene made for a scratch clip. Never throws.
 * @param sceneId - The scene's ID
 * @param say - Where to say the scene couldn't be removed
 */
function removeScratchScene(
  sceneId: string,
  say: (message: string) => void,
): void {
  try {
    const liveSet = LiveAPI.from(livePath.liveSet);
    // By id, since the scene's index moves if the call made or removed others.
    const sceneIndex = liveSet.getChildIds("scenes").indexOf(sceneId);

    if (sceneIndex < 0) {
      throw new Error("it is no longer in the Set");
    }

    liveSet.call("delete_scene", sceneIndex);
  } catch (error) {
    markSetChanged();
    say(
      `left an empty scene behind: couldn't remove the scratch scene (${errorMessage(error)})`,
    );
  }
}

/**
 * @param slot - A clip slot
 * @returns Whether it holds a clip; true when that can't be read
 */
function clipMayExist(slot: LiveAPI): boolean {
  try {
    return slot.child("clip").exists();
  } catch {
    return true;
  }
}
