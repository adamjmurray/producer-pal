// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import * as parser from "#src/notation/barbeat/parser/barbeat-parser.ts";
import { type ASTElement } from "#src/notation/barbeat/parser/barbeat-parser.ts";
import { midiToNoteName } from "#src/shared/pitch.ts";

interface Position {
  bar: number;
  beat: number;
}

/**
 * What an element is to the hint. `state` sets what later notes get; `copy` is
 * a bar copy or `@clear`; `other` is anything the bracket rewrite can't carry
 * (a pitch bracket, a repeat, an unknown element).
 */
type Kind = "pitch" | "position" | "state" | "copy" | "other";

interface Group {
  pitches: number[];
  positions: Position[];
  /** The positions ended; another one now follows a change */
  closed: boolean;
  /** Something sits among the pitches and positions that the rewrite would drop */
  other: boolean;
}

/**
 * Spot a bare pitch list over as many positions as it has pitches
 * (`C3 D3 E3 F3 1|1,2,3,4`). That plays a chord at every position, but it's
 * the shape a model writes when it means one pitch per position, so the clip's
 * entry says what landed and how to write the line. A chord over a different
 * number of positions is left alone: that's how chords are written.
 * Only a group of nothing but distinct pitches then distinct plain positions is
 * flagged, so the count holds and the rewrite keeps everything else. Any v0 in
 * the input can delete the group's notes, so then there's no hint.
 * Assumes the input already interpreted without error, so it parses.
 * @param input - The bar|beat notes
 * @returns What to say on the clip's entry, or null
 */
export function chordStepHint(input: string): string | null {
  const elements = parser.parse(input);

  if (elements.some(hasV0)) {
    return null;
  }

  let group: Group | null = null;

  for (const element of elements) {
    const kind = kindOf(element);

    if (kind === "pitch") {
      if (group == null || group.positions.length > 0 || group.closed) {
        const hint = group == null ? null : hintFor(group);

        if (hint != null) {
          return hint;
        }

        group = { pitches: [], positions: [], closed: false, other: false };
      }

      group.pitches.push(element.pitch as number);
    } else if (group != null) {
      addToGroup(group, element, kind);
    }
  }

  return group == null ? null : hintFor(group);
}

/**
 * @param element - The element
 * @returns Whether it sets v0, plainly or in a velocity bracket
 */
function hasV0(element: ASTElement): boolean {
  if (element.stream?.param === "velocity") {
    return element.stream.values.some(
      (value) => "velocity" in value && value.velocity === 0,
    );
  }

  return element.velocity === 0;
}

/**
 * Sort an element by what it does. An unknown shape is `other`, so it stops
 * the hint rather than slip past it.
 * @param element - The element
 * @returns Its kind
 */
function kindOf(element: ASTElement): Kind {
  if (element.pitch != null) {
    return "pitch";
  }

  if (element.beat != null) {
    // A repeat or a bar-less beat isn't a plain position
    return typeof element.beat === "number" && element.bar != null
      ? "position"
      : "other";
  }

  if (element.stream != null) {
    return element.stream.param === "pitch" ? "other" : "state";
  }

  if (
    element.velocity != null ||
    element.velocityStart != null ||
    element.duration != null ||
    element.probability != null
  ) {
    return "state";
  }

  return element.destination != null || element.clearBuffer === true
    ? "copy"
    : "other";
}

/**
 * Note what a non-pitch element does to the group. The group stays clean only
 * while it's pitches then an unbroken run of plain positions.
 * @param group - The group so far, changed in place
 * @param element - The element
 * @param kind - Its kind
 */
function addToGroup(group: Group, element: ASTElement, kind: Kind): void {
  if (kind === "position" && !group.closed) {
    group.positions.push({
      bar: element.bar as number,
      beat: element.beat as number,
    });
  } else if (
    kind === "position" ||
    kind === "other" ||
    group.positions.length === 0
  ) {
    // A change among the pitches, or a position after a change
    group.other = true;
  } else {
    group.closed = true;
  }
}

/**
 * @param group - A finished group
 * @returns The hint when the group has the one-per-position shape, or null
 */
function hintFor(group: Group): string | null {
  const count = group.pitches.length;
  const distinctPositions = new Set(
    group.positions.map(({ bar, beat }) => `${bar}|${beat}`),
  );

  // Two pitches on two beats is too often a real dyad to flag
  if (
    count < 3 ||
    group.other ||
    group.positions.length !== count ||
    distinctPositions.size !== count ||
    new Set(group.pitches).size !== count
  ) {
    return null;
  }

  const rewrite = rewriteFor(group);

  return rewrite == null
    ? null
    : `all ${count} pitches play on each beat (${count * count} notes); ` +
        `for one per beat, write ${rewrite} instead`;
}

/**
 * @param group - A group with the one-per-position shape
 * @returns The bracket form, or null when a pitch can't be named or the result
 *   wouldn't parse (a pickup before bar 1)
 */
function rewriteFor(group: Group): string | null {
  const names = group.pitches.map((pitch) => midiToNoteName(pitch));

  if (names.includes(null)) {
    return null;
  }

  const rewrite = `[${names.join(" ")}] ${formatPositions(group.positions)}`;

  try {
    parser.parse(rewrite);
  } catch {
    return null;
  }

  return rewrite;
}

/**
 * Write positions back the short way: `1|1,2,3,4 2|1`.
 * @param positions - Positions in order
 * @returns The bar|beat text
 */
function formatPositions(positions: Position[]): string {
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
