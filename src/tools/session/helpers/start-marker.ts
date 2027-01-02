// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { SAME_TIME_EPSILON } from "#src/shared/config.ts";

/**
 * Move the arrangement start marker, where the next play begins, and read it
 * back: Live ignores a position past `song_length` without a word.
 * @param liveSet - LiveAPI instance for live_set
 * @param beats - Where to put it, in Ableton beats
 * @returns Whether it is there now
 */
export function moveStartMarker(liveSet: LiveAPI, beats: number): boolean {
  liveSet.set("start_time", beats);

  return startMarkerIsAt(liveSet, beats);
}

/**
 * @param liveSet - LiveAPI instance for live_set
 * @param beats - A song position, in Ableton beats
 * @returns Whether the start marker is there
 */
export function startMarkerIsAt(liveSet: LiveAPI, beats: number): boolean {
  const now = liveSet.getProperty("start_time") as number;

  return Math.abs(now - beats) < SAME_TIME_EPSILON;
}

/**
 * @param liveSet - LiveAPI instance for live_set
 * @param beats - A song position, in Ableton beats
 * @returns Whether it is past the end of the song
 */
export function isPastSongEnd(liveSet: LiveAPI, beats: number): boolean {
  return beats > (liveSet.getProperty("song_length") as number);
}
