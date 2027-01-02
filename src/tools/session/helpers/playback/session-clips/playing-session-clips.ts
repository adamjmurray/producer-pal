// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { errorMessage } from "#src/shared/error-message.ts";
import { hasClipSlots } from "#src/tools/shared/arrangement/tracks/follows-arrangement.ts";
import { pathField } from "#src/tools/shared/validation/object-path-for-api.ts";

/** A Session clip a recording stops, as the result names it. */
export interface PlayingSessionClip {
  /** Missing when the track couldn't be read: `path` is then the track's */
  id?: string;
  path?: string;
  detail?: string;
}

/**
 * The Session clips playing now, one per track at most, return tracks included
 * where they have clip slots. One recording into its slot counts. Never throws
 * over a track it can't read: that track gets an entry saying so.
 * @param liveSet - LiveAPI instance for live_set
 * @param tracks - Its regular and return tracks, in Set order
 * @returns The clips, in Set order; none when the transport is stopped, even
 *   where Live would resume one
 */
export function playingSessionClips(
  liveSet: LiveAPI,
  tracks: LiveAPI[],
): PlayingSessionClip[] {
  if (!((liveSet.getProperty("is_playing") as number) > 0)) {
    return [];
  }

  return tracks.flatMap((track) => {
    try {
      return playingClipOn(track);
    } catch (error) {
      return {
        ...pathField(track),
        detail: `couldn't read whether a session clip was playing (${errorMessage(error)})`,
      };
    }
  });
}

// --- Helpers below main export ---

/**
 * @param track - A track
 * @returns The session clip it plays, or an empty list when it plays none
 */
function playingClipOn(track: LiveAPI): PlayingSessionClip[] {
  if (!hasClipSlots(track)) {
    return [];
  }

  const sceneIndex = track.getProperty("playing_slot_index") as number;

  if (!(sceneIndex >= 0)) {
    return [];
  }

  // A group track's slot has no clip; the tracks inside answer for themselves.
  // A clip that ran out can keep the slot index, so ask the clip too.
  const clip = track.child("clip_slots", String(sceneIndex), "clip");

  return clip.exists() && (clip.getProperty("is_playing") as number) > 0
    ? [{ id: clip.id, ...pathField(clip) }]
    : [];
}
