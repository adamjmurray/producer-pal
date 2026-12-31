// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import * as parser from "#src/notation/transform/parser/transform-parser.ts";
import { expectTimeRangeBounds } from "./parse-test-helpers.ts";

describe("Transform Parser - half-open range bounds", () => {
  it("expands a whole-bar wildcard N|* to a half-open range", () => {
    const result = parser.parse("3|*: velocity = 0");

    expect(result[0]!.timeRange).toStrictEqual({
      startBar: 3,
      startBeat: 1,
      endBar: 4, // the bar AFTER bar 3
      endBeat: 1,
      endExclusive: true,
    });
  });

  it("expands a whole-bar span A|*-B|* to span the named bars fully", () => {
    const result = parser.parse("1|*-3|*: velocity = 0");

    expect(result[0]!.timeRange).toStrictEqual({
      startBar: 1,
      startBeat: 1,
      endBar: 4, // the bar AFTER bar 3
      endBeat: 1,
      endExclusive: true,
    });
  });

  it("rejects a descending whole-bar span B|*-A|*", () => {
    // Mirrors the beatValue range descending guard: an end bar before the start
    // bar is a parse error, not a silent no-op. Equal bars stay valid.
    expect(() => parser.parse("3|*-1|*: velocity = 0")).toThrow(
      /end .* is before start/,
    );
    expect(() => parser.parse("3|*-3|*: velocity = 0")).not.toThrow();
  });

  it("marks the end bound exclusive with -<", () => {
    const result = parser.parse("3|1-<4|1: velocity = 0");

    expect(result[0]!.timeRange).toStrictEqual({
      startBar: 3,
      startBeat: 1,
      endBar: 4,
      endBeat: 1,
      endExclusive: true,
    });
  });

  it("composes a decimal-base offset start with the exclusive-end marker", () => {
    // The `-<` exclusive marker must not be swallowed by the start bound's `+n`
    // offset: `1|1.5+n/12` is the offset start, then `-<2|1` is the half-open end.
    const result = parser.parse("1|1.5+n/12-<2|1: velocity = 0");

    expectTimeRangeBounds(result, [1, 1.8333, 2, 1]);
    expect(result[0]!.timeRange!.endExclusive).toBe(true);
  });

  it("omits endExclusive for a default (inclusive) range", () => {
    const result = parser.parse("3|1-4|1: velocity = 0");

    expect(result[0]!.timeRange).toStrictEqual({
      startBar: 3,
      startBeat: 1,
      endBar: 4,
      endBeat: 1,
    });
  });

  it("composes a wildcard with a pitch lane", () => {
    const result = parser.parse("C1 3|*: velocity = 0");

    expect(result[0]!.pitchRange).toStrictEqual({
      startPitch: 36,
      endPitch: 36,
    });
    expect(result[0]!.timeRange!.endExclusive).toBe(true);
  });

  it.each(["1|*-2|3", "1|3-<2|*", "1|*-<2|*"])(
    "rejects %s, whose end is unclear",
    (range) => {
      expect(() => parser.parse(`${range}: v1`)).toThrow('but "-" found');
    },
  );

  describe("whole bar mixed with a beat", () => {
    const rangeOf = (range: string, options?: parser.ParseOptions) =>
      parser.parse(`${range}: v1`, options)[0]!.timeRange;

    it.each([
      ["1|*-<2|3", "1|1-<2|3"],
      ["1|*-<2|3.5", "1|1-<2|3.5"],
      ["1|*-<2|3+n/12", "1|1-<2|3+n/12"],
      ["1|*-<3|1-n/12", "1|1-<3|1-n/12"],
      ["2|*-<2|1", "2|1-<2|1"],
      ["1|3-2|*", "1|3-<3|1"],
      ["1|1.5+n/12-2|*", "1|1.5+n/12-<3|1"],
      ["2|1-n/12-2|*", "2|1-n/12-<3|1"],
    ])("reads %s as %s", (range, same) => {
      expect(rangeOf(range)).toStrictEqual(rangeOf(same));
      expect(rangeOf(range)!.endExclusive).toBe(true);
    });

    it("borrows across the bar line in the clip's meter", () => {
      expect(rangeOf("1|*-<2|1-n/4", { beatsPerBar: 3 })).toStrictEqual({
        startBar: 1,
        startBeat: 1,
        endBar: 1,
        endBeat: 3,
        endExclusive: true,
      });
    });

    it.each([
      ["3|*-<2|3", "end 2|3 is before start 3|*"],
      ["2|*-<2|1-n/12", "end 2|1-n/12 is before start 2|*"],
      ["3|5-2|*", "end 2|* is before start 3|5"],
      ["3|1-2|*", "end 2|* is before start 3|1"],
      ["3|5-3|*", "end 3|* is before start 3|5"],
      ["3|4+n/4-3|*", "end 3|* is before start 3|4+n/4"],
    ])("rejects %s, which ends before it starts", (range, message) => {
      expect(() => rangeOf(range)).toThrow(`Invalid time range: ${message}`);
    });

    it("judges a start past the bar by the meter", () => {
      expect(() => rangeOf("3|5-3|*", { beatsPerBar: 6 })).not.toThrow();
      expect(() => rangeOf("3|4-3|*", { beatsPerBar: 3 })).toThrow(
        "end 3|* is before start 3|4",
      );
    });

    it("keeps the 0-indexed errors", () => {
      expect(() => rangeOf("1|*-<2|0")).toThrow(/beats are 1-indexed/);
      expect(() => rangeOf("1|0-2|*")).toThrow(/beats are 1-indexed/);
      expect(() => rangeOf("1|*-<0|3")).toThrow(/bars are 1-indexed/);
      expect(() => rangeOf("0|*-<2|3")).toThrow(/bars are 1-indexed/);
      expect(() => rangeOf("1|3-0|*")).toThrow(/bars are 1-indexed/);
      expect(() => rangeOf("0|3-2|*")).toThrow(/bars are 1-indexed/);
    });
  });
});
