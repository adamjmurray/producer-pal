// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// A session clip that is still recording can't be copied: it reports a length
// of millions of bars, so a copy to the arrangement would be that long, and
// Live silently declines every other copy of it. Arrangement clips never
// record: Live shows no clip there until the take ends.

import { sceneCapReason } from "#src/tools/shared/clip/create-missing-scenes.ts";

/**
 * Whether a clip is a take that is still being recorded. Overdubbing into a
 * finished MIDI clip sets is_recording too, but that clip has its real length
 * and copies fine.
 * @param clip - Any clip
 * @returns True until the take ends
 */
export function isUnfinishedTake(clip: LiveAPI): boolean {
  return (
    (clip.getProperty("is_recording") as number) > 0 &&
    !((clip.getProperty("is_overdubbing") as number) > 0)
  );
}

/**
 * Why a clip can't be copied or moved while it records. Ask after the reasons
 * that trying again won't fix.
 * @param clip - The clip to copy or move
 * @returns The reason, or null when it isn't recording
 */
export function recordingBlocker(clip: LiveAPI): string | null {
  return isUnfinishedTake(clip)
    ? "the clip is still recording; try again once it stops"
    : null;
}

/**
 * Why a clip can't be copied or moved into a slot while it records. A scene
 * past the auto-create cap comes first: trying again won't reach it.
 * @param clip - The clip to copy or move
 * @param sceneIndex - The destination slot's scene
 * @returns The reason, or null when it isn't recording
 */
export function recordingSlotBlocker(
  clip: LiveAPI,
  sceneIndex: number,
): string | null {
  const recording = recordingBlocker(clip);

  return recording == null ? null : (sceneCapReason(sceneIndex) ?? recording);
}

/**
 * Names the clips that hold up a copy, and says when to try again.
 * @param paths - Where the recording clips sit, at least one
 * @returns The clause
 */
export function stillRecording(paths: string[]): string {
  return paths.length === 1
    ? `the clip at ${paths[0]} is still recording; try again once it stops`
    : `the ${paths.length} clips (${paths.join(", ")}) are still recording; try again once they stop`;
}

/**
 * What a copy that went ahead says about the recording clips it left out.
 * @param paths - Where the recording clips sit
 * @returns The detail, or undefined when there are none
 */
export function recordingClipsLeftOut(paths: string[]): string | undefined {
  if (paths.length === 0) {
    return undefined;
  }

  return paths.length === 1
    ? `the clip at ${paths[0]} was not copied: it is still recording`
    : `the ${paths.length} clips (${paths.join(", ")}) were not copied: they are still recording`;
}

/**
 * Why Live made no copy of a track or scene and threw nothing, as it does
 * while one of its session clips records.
 * @param source - The path of the track or scene
 * @param clips - The session clips it holds
 * @returns The reason, naming the recording clips if there are any
 */
export function noCopyReason(
  source: string,
  clips: Array<{ path: string; clip: LiveAPI }>,
): string {
  const recording = clips.filter(({ clip }) => isUnfinishedTake(clip));

  return recording.length === 0
    ? `Live made no copy of ${source}`
    : `Live can't copy ${source} while ${stillRecording(recording.map(({ path }) => path))}`;
}
