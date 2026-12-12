// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import * as parser from "#src/notation/barbeat/parser/barbeat-parser.ts";
import { type ASTElement } from "#src/notation/barbeat/parser/barbeat-parser.ts";
import { formatBeatPosition } from "#src/notation/barbeat/serializer/helpers/barbeat-serializer-fractions.ts";
import { parseBeatsPerBar } from "#src/notation/barbeat/time/barbeat-time.ts";
import { midiToNoteName } from "#src/shared/pitch.ts";

/** The clip's meter, so beats print the way the clip reads them */
export interface ChordHintMeter {
  timeSigNumerator?: number;
  timeSigDenominator?: number;
}

interface ParseOptions {
  timeSigDenominator: number | undefined;
  beatsPerBar: number;
}

interface Position {
  bar: number;
  beat: number;
}

/**
 * What an element is to the hint. `state` sets what later notes get; `copy` is
 * a bar copy or `@clear`; `bracket` is a pitch bracket, which later positions
 * use in place of the group; `other` is anything the bracket rewrite can't
 * carry (a repeat, an unknown element).
 */
type Kind = "pitch" | "position" | "state" | "copy" | "bracket" | "other";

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
 * The hint reads as a conditional: it says what landed, then how to write one
 * pitch per position if that was the intent.
 * Only a group of nothing but distinct pitches then distinct plain positions is
 * flagged, so the count holds and the rewrite keeps everything else. A pitch
 * bracket after the positions ends the group; later positions belong to it.
 * Any v0 in the input can delete the group's notes, so then there's no hint.
 * Assumes the input already interpreted without error, so it parses.
 * @param input - The bar|beat notes
 * @param meter - The clip's time signature; omitted reads as 4/4
 * @returns What to say on the clip's entry, or null
 */
export function chordStepHint(
  input: string,
  meter: ChordHintMeter = {},
): string | null {
  const parseOptions = {
    timeSigDenominator: meter.timeSigDenominator,
    beatsPerBar: parseBeatsPerBar(meter),
  };
  const elements = parser.parse(input, parseOptions);

  if (elements.some(hasV0)) {
    return null;
  }

  let group: Group | null = null;

  for (const element of elements) {
    const kind = kindOf(element);

    // A new pitch after the positions, or a pitch bracket (whose pitches the
    // later positions use instead), ends the group
    if (group != null && endsGroup(group, kind)) {
      const hint = hintFor(group, parseOptions);

      if (hint != null) {
        return hint;
      }

      group = null;
    }

    if (kind === "pitch" || kind === "bracket") {
      group ??= { pitches: [], positions: [], closed: false, other: false };

      if (kind === "pitch") {
        group.pitches.push(element.pitch as number);
      } else {
        // Bare pitches that follow layer onto the bracket, so the group's
        // notes aren't just its own
        group.other = true;
      }
    } else if (group != null) {
      addToGroup(group, element, kind);
    }
  }

  return group == null ? null : hintFor(group, parseOptions);
}

/**
 * @param group - The group so far
 * @param kind - The kind of the next element
 * @returns Whether that element ends the group
 */
function endsGroup(group: Group, kind: Kind): boolean {
  if (kind === "bracket") {
    return group.positions.length > 0;
  }

  return kind === "pitch" && (group.positions.length > 0 || group.closed);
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
    return element.stream.param === "pitch" ? "bracket" : "state";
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
 * @param parseOptions - The meter the rewrite is checked under
 * @returns The hint when the group has the one-per-position shape, or null
 */
function hintFor(group: Group, parseOptions: ParseOptions): string | null {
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

  const rewrite = rewriteFor(group, parseOptions);

  return rewrite == null
    ? null
    : `all ${count} pitches play on each beat (${count * count} notes). ` +
        `If you meant one pitch per beat, write ${rewrite} instead`;
}

/**
 * @param group - A group with the one-per-position shape
 * @param parseOptions - The meter the rewrite is checked under
 * @returns The bracket form, or null when a pitch can't be named or the result
 *   wouldn't parse (a pickup before bar 1)
 */
function rewriteFor(group: Group, parseOptions: ParseOptions): string | null {
  const names = group.pitches.map((pitch) => midiToNoteName(pitch));

  if (names.includes(null)) {
    return null;
  }

  const positions = formatPositions(
    group.positions,
    parseOptions.timeSigDenominator,
  );
  const rewrite = `[${names.join(" ")}] ${positions}`;

  try {
    parser.parse(rewrite, parseOptions);
  } catch {
    return null;
  }

  return rewrite;
}

/**
 * Write positions back the short way: `1|1,2,3,4 2|1`. A tuplet beat prints
 * as a note-value offset (`1+n/12`), not a long decimal.
 * @param positions - Positions in order
 * @param timeSigDenominator - The clip's beat unit, for tuplet offsets
 * @returns The bar|beat text
 */
function formatPositions(
  positions: Position[],
  timeSigDenominator: number | undefined,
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

  return bars
    .map(({ bar, beats }) => {
      const printed = beats.map((beat) =>
        formatBeatPosition(beat, timeSigDenominator),
      );

      return `${bar}|${printed.join(",")}`;
    })
    .join(" ");
}
