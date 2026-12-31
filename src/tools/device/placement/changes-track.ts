// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

const TRACK = /^live_set (?:tracks \d+|return_tracks \d+|master_track)/;

/**
 * Whether a device moved from one place to another leaves its track. Live drops
 * the device's automation when it does. It keeps it for a reorder within the
 * track, and keeps at least the clip envelopes for a move into a rack chain
 * there. Return and main tracks are assumed to act like any other track.
 * @param from - Live API path of the device or its container before
 * @param to - Live API path of the device or its container after
 * @returns True when the two are on different tracks
 */
export function changesTrack(from: string, to: string): boolean {
  return TRACK.exec(from)?.[0] !== TRACK.exec(to)?.[0];
}
