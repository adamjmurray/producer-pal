// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { splitEntries } from "#src/tools/shared/validation/lists/split-entries.ts";

// When Producer Pal last changed the Set in a way that can change its sound,
// so a listener read can say its bars were measured before it. Edits made by
// hand in Live aren't seen.

const LISTENER = "ppal listener";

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
  if (SILENT_TOOLS.has(tool) || addsOnlyListeners(tool, args)) {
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

// Adding a listener doesn't change what anything sounds like.
function addsOnlyListeners(
  tool: string,
  args: Record<string, unknown>,
): boolean {
  const names = args.deviceName ?? args.device;

  return (
    tool === "ppal-create-device" &&
    typeof names === "string" &&
    splitEntries(names).every((name) => name.trim().toLowerCase() === LISTENER)
  );
}
