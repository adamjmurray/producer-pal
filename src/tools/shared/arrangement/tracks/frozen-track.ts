// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { targetLabel } from "#src/tools/shared/validation/object-path-for-api.ts";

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

/**
 * Why a write a frozen track won't take is refused.
 * @param track - The frozen track
 * @returns The reason, naming the track
 */
export function frozenTrackReason(track: LiveAPI): string {
  return `track ${targetLabel(track)} is frozen; ${UNFREEZE_ADVICE}`;
}
