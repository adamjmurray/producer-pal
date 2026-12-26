// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/** What to do about a frozen track: Live's API can't unfreeze one. */
export const UNFREEZE_ADVICE = "ask the user to unfreeze it";

/**
 * Whether a track is frozen, so it plays its freeze audio in place of its clips
 * and devices. Only regular tracks can be.
 * @param track - The track
 * @returns True when it is frozen
 */
export function isFrozenTrack(track: LiveAPI): boolean {
  return (
    track.category === "regular" &&
    (track.getProperty("is_frozen") as number) > 0
  );
}
