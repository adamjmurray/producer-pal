// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Which of a trimmed clip's notes sound. Live keeps every note of a trimmed
 * clip, and a read gives the span that plays (`plays: "3|1-5|1"`).
 */

import { readbackNotes } from "./midi-json-readback.ts";

const BEATS_PER_BAR = 4;

/**
 * The pitches a 4/4 clip plays, in the order they start.
 * @param result - A ppal-read-clip result with midi-json notes
 * @returns MIDI pitches, or null when the notes can't be read
 */
export function soundingPitches(result: unknown): number[] | null {
  const notes = readbackNotes(result);
  const { plays } = result as { plays?: unknown };

  if (notes == null) {
    return null;
  }

  // No `plays` means every note sounds.
  const [from, to] =
    typeof plays === "string"
      ? plays.split("-").map(beatsAt)
      : [-Infinity, Infinity];

  return notes
    .filter(
      ({ start_time: start }) =>
        start >= (from ?? Number.NaN) && start < (to ?? Number.NaN),
    )
    .toSorted((a, b) => a.start_time - b.start_time)
    .map(({ pitch }) => pitch);
}

/**
 * @param position - A bar|beat position in 4/4
 * @returns Beats from 1|1, or NaN when it isn't a plain one
 */
function beatsAt(position: string): number {
  const [bar, beat] = position.split("|").map(Number);

  return ((bar ?? Number.NaN) - 1) * BEATS_PER_BAR + (beat ?? Number.NaN) - 1;
}
