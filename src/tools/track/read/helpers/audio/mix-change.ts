// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { namesAnalyzer } from "#src/tools/device/placement/analyzer-device-name.ts";
import { splitEntries } from "#src/tools/shared/validation/lists/split-entries.ts";

// When Producer Pal last changed the Set in a way that can change its sound,
// so an analyzer read can say its bars were measured before it. Edits made by
// hand in Live aren't seen.

// Tools whose writes never change the sound: selection and the transport.
const SILENT_TOOLS = new Set(["ppal-select", "ppal-playback"]);

let lastChangeAt: number | undefined;

/**
 * Note a tool call that may have changed the Set.
 * @param tool - The tool's name
 * @param args - Its args
 * @param at - When, in ms since the epoch
 */
export function noteMixChange(
  tool: string,
  args: Record<string, unknown>,
  at = Date.now(),
): void {
  if (SILENT_TOOLS.has(tool) || addsOnlyAnalyzers(tool, args)) {
    return;
  }

  lastChangeAt = at;
}

/**
 * @returns When Producer Pal last changed the sound, or undefined since this
 * device loaded
 */
export function lastMixChange(): number | undefined {
  return lastChangeAt;
}

/** Forget the last change (tests). */
export function resetMixChange(): void {
  lastChangeAt = undefined;
}

// Adding an analyzer doesn't change what anything sounds like.
function addsOnlyAnalyzers(
  tool: string,
  args: Record<string, unknown>,
): boolean {
  const names = args.deviceName ?? args.device;

  return (
    tool === "ppal-create-device" &&
    typeof names === "string" &&
    splitEntries(names).every(namesAnalyzer)
  );
}
