// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { isFrozenTrack } from "#src/tools/shared/arrangement/tracks/frozen-track.ts";
import { isGroupTrack } from "#src/tools/shared/arrangement/tracks/tracks-inside-group.ts";
import { canBeArmed } from "#src/tools/track/update/helpers/track-switch-updates.ts";

/**
 * Whether the track has a monitoring switch. Live 13 lets a return track be
 * armed, but it still has no monitoring: Live ignores a write to it. A frozen
 * track can't be armed, but Live takes its monitoring.
 * @param track - Track object
 * @returns True when monitoring can be read and set
 */
export function hasMonitoring(track: LiveAPI): boolean {
  return (
    (canBeArmed(track) && track.category !== "return") ||
    (isFrozenTrack(track) && !isGroupTrack(track))
  );
}
