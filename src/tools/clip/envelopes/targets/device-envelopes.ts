// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type ClipResult } from "#src/tools/clip/helpers/clip-results.ts";
import { type ResolvedEnvelopeLine } from "./envelope-targets.ts";

/** What a clear says when the parameter had no envelope. */
export const NOTHING_TO_CLEAR = "there was no envelope to clear";

// Marks a clip's entry. Non-enumerable, so JSON and equality checks ignore it.
const DEVICE_ENVELOPE = Symbol("deviceEnvelope");

/**
 * Remember on a clip's entry that a line which landed changed an envelope in
 * the track's device chain: a device's param, or a rack chain's own mixer.
 * @param entry - The clip's entry, marked in place
 * @param line - The line that landed, with the parameter it reaches
 * @param note - What the line had to say
 */
export function markDeviceEnvelope(
  entry: ClipResult,
  line: ResolvedEnvelopeLine,
  note: string | undefined,
): void {
  const inDevices =
    "hosted" in line || ("target" in line && line.target.device != null);

  if (inDevices && note !== NOTHING_TO_CLEAR) {
    Object.defineProperty(entry, DEVICE_ENVELOPE, {
      value: true,
      configurable: true,
    });
  }
}

/**
 * Whether a clip's entry was marked by {@link markDeviceEnvelope}.
 * @param entry - The clip's entry
 * @returns True when an envelope in the device chain was changed
 */
export function changedDeviceEnvelope(entry: object): boolean {
  return (entry as { [DEVICE_ENVELOPE]?: true })[DEVICE_ENVELOPE] === true;
}
