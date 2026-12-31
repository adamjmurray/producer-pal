// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { changedDeviceEnvelope } from "#src/tools/clip/envelopes/targets/device-envelopes.ts";
import { RENDERED_CHANGES } from "./rendered-changes.ts";

const RENDERED: ReadonlySet<string> = new Set(Object.values(RENDERED_CHANGES));

/**
 * Whether an update changed something of a clip that its track won't play while
 * frozen. An envelope counts by where it landed: the track's own mixer plays
 * live, its devices don't.
 * @param entry - The clip's entry
 * @param landed - What the write changed
 * @returns True when the change isn't heard on a frozen track
 */
export function unheardClipWrite(
  entry: object,
  landed: readonly string[],
): boolean {
  return (
    changedDeviceEnvelope(entry) ||
    landed.some((change) => RENDERED.has(change))
  );
}
