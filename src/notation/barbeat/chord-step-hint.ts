// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import * as parser from "#src/notation/barbeat/parser/barbeat-parser.ts";
import { type ASTElement } from "#src/notation/barbeat/parser/barbeat-parser.ts";
import { midiToNoteName } from "#src/shared/pitch.ts";

interface Group {
  pitches: number[];
  positions: Array<{ bar: number; beat: number }>;
  /** A pitch bracket, a repeat or a bar-less position: not the shape we flag */
  other: boolean;
}

/**
 * Spot a bare pitch list over as many positions as it has pitches
 * (`C3 D3 E3 F3 1|1,2,3,4`). That plays a chord at every position, but it's
 * the shape a model writes when it means one pitch per position, so the clip's
 * entry says what landed and how to write the line. A chord over a different
 * number of positions is left alone: that's how chords are written.
 * Assumes the input already interpreted without error, so it parses.
 * @param input - The bar|beat notes
 * @returns What to say on the clip's entry, or null
 */
export function chordStepHint(input: string): string | null {
  let group: Group = emptyGroup();

  for (const element of parser.parse(input)) {
    if (element.pitch != null) {
      if (group.positions.length > 0) {
        const hint = hintFor(group);

        if (hint != null) {
          return hint;
        }

        group = emptyGroup();
      }

      group.pitches.push(element.pitch);
    } else {
      addToGroup(group, element);
    }
  }

  return hintFor(group);
}

/**
 * @returns A group with nothing in it yet
 */
function emptyGroup(): Group {
  return { pitches: [], positions: [], other: false };
}

/**
 * Note what a non-pitch element does to the group.
 * @param group - The group so far, changed in place
 * @param element - The element
 */
function addToGroup(group: Group, element: ASTElement): void {
  if (element.stream?.param === "pitch") {
    group.other = true;
  } else if (element.beat != null) {
    if (typeof element.beat === "number" && element.bar != null) {
      group.positions.push({ bar: element.bar, beat: element.beat });
    } else {
      group.other = true;
    }
  }
}

/**
 * @param group - A finished group
 * @returns The hint when the group has the one-per-position shape, or null
 */
function hintFor(group: Group): string | null {
  const count = group.pitches.length;

  // Two pitches on two beats is too often a real dyad to flag
  if (count < 3 || group.other || group.positions.length !== count) {
    return null;
  }

  const names = group.pitches.map((pitch) => midiToNoteName(pitch)).join(" ");

  return (
    `all ${count} pitches play on each beat (${count * count} notes); ` +
    `for one per beat, write [${names}] ${formatPositions(group.positions)} instead`
  );
}

/**
 * Write positions back the short way: `1|1,2,3,4 2|1`.
 * @param positions - Positions in order
 * @returns The bar|beat text
 */
function formatPositions(
  positions: Array<{ bar: number; beat: number }>,
): string {
  const bars: Array<{ bar: number; beats: number[] }> = [];

  for (const { bar, beat } of positions) {
    const last = bars.at(-1);

    if (last?.bar === bar) {
      last.beats.push(beat);
    } else {
      bars.push({ bar, beats: [beat] });
    }
  }

  return bars.map(({ bar, beats }) => `${bar}|${beats.join(",")}`).join(" ");
}
