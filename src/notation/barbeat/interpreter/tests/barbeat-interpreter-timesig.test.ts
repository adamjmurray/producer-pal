// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { createNote } from "#src/test/test-data-builders.ts";
import { interpretNotation } from "#src/notation/barbeat/interpreter/barbeat-interpreter.ts";
import { barBeatToMusicalBeats } from "#src/notation/barbeat/time/barbeat-time.ts";
import {
  capturedWarnings,
  clearCapturedWarnings,
} from "#src/shared/max/v8-warning-capture.ts";

const warningFor = (beat: number, beatsPerBar: number): string =>
  `Beat ${beat} exceeds the bar (beatsPerBar=${beatsPerBar}); it will land in a later bar — did you mean a higher bar number?`;

/**
 * Interpret notes in a meter.
 * @param notes - bar|beat notes
 * @param timeSigNumerator - Time signature numerator
 * @param timeSigDenominator - Time signature denominator
 * @returns Each note's start, in Ableton beats
 */
function startsOf(
  notes: string,
  timeSigNumerator = 4,
  timeSigDenominator = 4,
): number[] {
  return interpretNotation(notes, {
    timeSigNumerator,
    timeSigDenominator,
  }).map((note) => note.start_time);
}

describe("bar|beat interpretNotation() - time signatures", () => {
  it("supports different time signatures via the beatsPerBar option (legacy)", () => {
    const result = interpretNotation("C3 1|1 D3 2|1", { beatsPerBar: 3 });

    expect(result).toStrictEqual([
      createNote(),
      createNote({ pitch: 62, start_time: 3 }),
    ]);
  });
  it("supports different time signatures via timeSigNumerator/timeSigDenominator", () => {
    const result = interpretNotation("C3 1|1 D3 2|1", {
      timeSigNumerator: 3,
      timeSigDenominator: 4,
    });

    expect(result).toStrictEqual([
      createNote(),
      createNote({ pitch: 62, start_time: 3 }),
    ]);
  });
  it("converts time signatures with half-note denominators correctly", () => {
    // Default duration is a quarter note regardless of meter — 1 Ableton beat in 2/2
    const result = interpretNotation("C3 1|1 D3 1|2", {
      timeSigNumerator: 2,
      timeSigDenominator: 2,
    });

    expect(result).toStrictEqual([
      createNote({ duration: 1 }),
      createNote({ pitch: 62, start_time: 2, duration: 1 }),
    ]);
  });
  it("prefers timeSigNumerator/timeSigDenominator over beatsPerBar", () => {
    const result = interpretNotation("C3 1|1 D3 2|1", {
      beatsPerBar: 4,
      timeSigNumerator: 3,
      timeSigDenominator: 4,
    });

    expect(result).toStrictEqual([
      createNote(),
      createNote({ pitch: 62, start_time: 3 }),
    ]);
  });
  it("converts time signatures with different denominators correctly", () => {
    // Default duration is a quarter note regardless of meter — 1 Ableton beat in 6/8
    const result = interpretNotation("C3 1|1 D3 1|3", {
      timeSigNumerator: 6,
      timeSigDenominator: 8,
    });

    expect(result).toStrictEqual([
      createNote({ duration: 1 }),
      createNote({ pitch: 62, start_time: 1, duration: 1 }),
    ]);
  });
  it("throws error when only timeSigNumerator is provided", () => {
    expect(() => interpretNotation("C3", { timeSigNumerator: 4 })).toThrow(
      "Time signature must be specified with both numerator and denominator",
    );
  });
  it("throws error when only timeSigDenominator is provided", () => {
    expect(() => interpretNotation("C3", { timeSigDenominator: 4 })).toThrow(
      "Time signature must be specified with both numerator and denominator",
    );
  });
});

describe("bar|beat interpretNotation() - a beat past the bar", () => {
  it("warns, and leaves the note where the beat lands", () => {
    expect(startsOf("C3 1|9")).toStrictEqual([8]);
    expect(capturedWarnings()).toStrictEqual([warningFor(9, 4)]);
  });

  it("warns once, for the first one, however many notes run past", () => {
    startsOf("C3 E3 1|1,6,7 D3 2|9 2|10");

    expect(capturedWarnings()).toStrictEqual([warningFor(6, 4)]);
  });

  it("warns once across the strings one request interprets", () => {
    startsOf("C3 1|9");
    startsOf("C3 1|9", 3, 4);

    expect(capturedWarnings()).toStrictEqual([warningFor(9, 4)]);
  });

  it("checks an item that restates its own bar", () => {
    startsOf("C3 1|1,2|7");

    expect(capturedWarnings()).toStrictEqual([warningFor(7, 4)]);
  });

  // The next bar's downbeat is one beat past the last, and neither place flags
  // it: beat 4 in 3/4, beat 5 in 4/4, beat 7 in 6/8.
  it.each([
    ["1|4", 3, 4],
    ["1|4.5", 3, 4],
    ["1|5", 3, 4],
    ["1|4.75", 4, 4],
    ["1|5", 4, 4],
    ["1|5.25", 4, 4],
    ["1|4+n/4", 4, 4],
    ["1|4+n/2", 4, 4],
    ["1|6", 6, 8],
    ["1|7", 6, 8],
    ["1|8", 6, 8],
    ["1|6+n/4", 6, 8],
    ["1|1-n/4", 4, 4],
  ])("flags %s in %i/%i exactly when `start` does", (position, num, den) => {
    barBeatToMusicalBeats(position, num, den);

    const fromStart = [...capturedWarnings()];

    clearCapturedWarnings();
    startsOf(`C3 ${position}`, num, den);

    expect(
      capturedWarnings().filter((text) => text.includes("exceeds the bar")),
    ).toStrictEqual(fromStart);
  });

  it("stays quiet for a beat list ending on the next downbeat", () => {
    expect(startsOf("C3 1|1,2,3,4", 3, 4)).toStrictEqual([0, 1, 2, 3]);
    expect(capturedWarnings()).toStrictEqual([]);
  });

  it("warns for a beat list reaching past the next downbeat", () => {
    expect(startsOf("C3 1|1,2,3,4,5", 3, 4)).toStrictEqual([0, 1, 2, 3, 4]);
    expect(capturedWarnings()).toStrictEqual([warningFor(5, 3)]);
  });

  it("stays quiet for repeats and bar copies that run over the bar line", () => {
    startsOf("n/8 C3 1|1x16 D3 1|3x6@n/4 E3 1|1x4@1bar @5-8=1-2");

    expect(capturedWarnings()).toStrictEqual([]);
  });

  it("warns for a repeat that starts past the bar", () => {
    startsOf("C3 1|9x2@n/4");

    expect(capturedWarnings()).toStrictEqual([warningFor(9, 4)]);
  });
});
