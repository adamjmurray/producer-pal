// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { isGroupTrack } from "#src/tools/shared/arrangement/tracks/tracks-inside-group.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { arrangementPath } from "#src/tools/shared/validation/helpers/object-paths.ts";
import { targetLabel } from "#src/tools/shared/validation/object-path-for-api.ts";
import {
  isFrozenTrack,
  UNFREEZE_ADVICE,
} from "#src/tools/shared/arrangement/tracks/frozen-track.ts";
import { toLiveApiId } from "#src/tools/shared/helpers/live-api-values.ts";
import { groupTrackHoldsNoClips } from "./slot-contents/group-track-clips.ts";

/**
 * Copies a session clip into another slot, reporting the copy only when Live
 * actually made one. `duplicate_clip_to` returns success and copies nothing
 * when it declines, so the destination's clip id is read before and after:
 * still empty, or still the same clip, means nothing was copied. Callers that
 * delete the source afterwards depend on this — a path lookup alone would find
 * the clip already sitting in an occupied slot and call it the copy.
 * @param sourceClipSlot - Clip slot holding the clip to copy
 * @param destClipSlot - Clip slot to copy into
 * @returns The new clip, or null when Live made no copy
 */
export function copyClipToSlot(
  sourceClipSlot: LiveAPI,
  destClipSlot: LiveAPI,
): LiveAPI | null {
  const idBefore = clipIdInSlot(destClipSlot);

  // A slot copied onto itself is a no-op in Live (measured on 12.4.3: returns
  // id 0, clip untouched), so it reads back as the same id and reports no copy
  // — and a caller's hoisted source clip survives the call.
  sourceClipSlot.call("duplicate_clip_to", toLiveApiId(destClipSlot.id));

  const newClip = destClipSlot.child("clip");

  if (!newClip.exists() || newClip.id === idBefore) {
    return null;
  }

  return newClip;
}

/**
 * How a result says a copy landed on the clip a slot already held. One wording
 * for every tool that copies into a slot.
 * @param destPath - The slot the copy landed in
 * @returns The note for that copy's entry
 */
export function clipOverwriteNote(destPath: string): string {
  return `overwrote the existing clip at ${destPath}`;
}

/**
 * Says why a track won't take a copy of a clip, for a warning the caller words
 * itself. Live declines these copies without reporting anything, so checking
 * first is the only way to name the reason.
 * @param clipIsMidi - Whether the clip being copied is MIDI
 * @param trackIndex - Destination track index
 * @param track - The destination track, when the caller already has it
 * @returns The reason, or null when the track takes the copy
 */
export function clipCopyBlocker(
  clipIsMidi: boolean,
  trackIndex: number,
  track: LiveAPI = LiveAPI.from(livePath.track(trackIndex)),
): string | null {
  // Before the type read, which can't tell a missing track from an audio one: a
  // track that isn't there reports no has_midi_input, so a MIDI clip aimed at a
  // mistyped index gets blamed for its own type and an audio clip sails through
  // to a duplicate that quietly copies nothing.
  if (!track.exists()) {
    return `track ${arrangementPath(trackIndex)} does not exist`;
  }

  // Before the type read too: a group reports no MIDI input, so it would be
  // called an audio track.
  if (isGroupTrack(track)) {
    return groupTrackHoldsNoClips(track);
  }

  const trackIsMidi = (track.getProperty("has_midi_input") as number) > 0;

  if (clipIsMidi !== trackIsMidi) {
    const needs = clipIsMidi
      ? "a MIDI clip needs a MIDI track"
      : "an audio clip needs an audio track";

    return `track ${targetLabel(track)} is ${trackIsMidi ? "MIDI" : "audio"}; ${needs}`;
  }

  // A frozen track still reports has_midi_input, so the type check passes and
  // the copy is refused anyway.
  if (isFrozenTrack(track)) {
    return `track ${targetLabel(track)} is frozen; ${UNFREEZE_ADVICE}`;
  }

  return null;
}

/**
 * Reads the id of the clip a slot already holds.
 * @param clipSlot - Clip slot to read
 * @returns The clip's id, or null when the slot is empty
 */
function clipIdInSlot(clipSlot: LiveAPI): string | null {
  if (!clipSlot.getProperty("has_clip")) {
    return null;
  }

  return clipSlot.child("clip").id;
}
