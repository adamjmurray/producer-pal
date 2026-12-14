// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { askKeepLast } from "#src/tools/device/placement/keep-last-listener.ts";
import {
  type TargetNotes,
  noteTarget,
} from "#src/tools/shared/helpers/target-notes.ts";
import { objectPathForApi } from "#src/tools/shared/validation/object-path-for-api.ts";

/** What a call can set that a listener never hears: the fader, pan (stereo or
 * split) and mute come after every device in the chain. */
interface AfterTheChain {
  gainDb?: number;
  pan?: number;
  leftPan?: number;
  rightPan?: number;
  mute?: boolean;
}

const AFTER_THE_CHAIN = [
  "gainDb",
  "pan",
  "leftPan",
  "rightPan",
  "mute",
] as const;

/**
 * Say on the track's entry that a PPal Listener on it can't hear the fader,
 * pan (any kind) or mute the call just wrote, and that a Utility before it can. The write
 * stands: this is only information. Nothing is asked of the track's devices
 * unless the call wrote one of the three.
 * @param track - The track written
 * @param args - The call's values
 * @param notes - What the track's entry has to say, added to; also says which
 *   params did nothing here
 */
export function noteListenerCantHear(
  track: LiveAPI,
  args: AfterTheChain,
  notes: TargetNotes,
): void {
  const isMain = track.category === "master";
  const written = AFTER_THE_CHAIN.filter(
    (param) =>
      args[param] != null &&
      !notes.refused.includes(param) &&
      // The main track has no mute to write.
      !(isMain && param === "mute"),
  );

  if (written.length === 0) {
    return;
  }

  for (const id of track.getChildIds("devices")) {
    const device = LiveAPI.from(id);

    // Users can rename a device, so only the listener itself says it is one.
    if (askKeepLast(device) != null) {
      const where = objectPathForApi(device);
      const listener = where == null ? "on this track" : `at ${where}`;

      noteTarget(
        notes,
        `the PPal Listener ${listener} can't hear ${nameList(written)}, so this change won't show in its readings`,
      );

      return;
    }
  }
}

// --- Helpers below main export ---

/**
 * @param names - One or more param names
 * @returns "a", "a and b" or "a, b and c"
 */
function nameList(names: readonly string[]): string {
  return names.length < 2
    ? names.join("")
    : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}
