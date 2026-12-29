// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { evaluateTransform } from "#src/notation/transform/transform-evaluator.ts";
import { createContext } from "./transform-evaluator-test-helpers.ts";

describe("Transform Evaluator", () => {
  describe("pitch filtering", () => {
    it("applies transform to matching pitch", () => {
      const result = evaluateTransform("C3: velocity += 10", {
        ...createContext(),
        pitch: 60,
      });

      expect(result.velocity!.value).toBe(10);
    });

    it("skips transform for non-matching pitch", () => {
      const result = evaluateTransform("C3: velocity += 10", {
        ...createContext(),
        pitch: 61,
      });

      expect(result).toStrictEqual({});
    });

    it("applies transform when no pitch specified", () => {
      const result = evaluateTransform("velocity += 10", {
        ...createContext(),
        pitch: 60,
      });

      expect(result.velocity!.value).toBe(10);
    });

    it("does not carry a single-pitch selector to later lines (per-line, no sticky)", () => {
      // A note OUTSIDE the first line's C3 selector: that line is skipped, but the
      // unselected second line still applies to every note. Pitch selectors do not
      // persist across lines — they behave per-line, like time-range selectors.
      const result = evaluateTransform("C3: velocity += 10\ntiming += 0.05", {
        ...createContext(),
        pitch: 67, // G3, not C3
      });

      expect(result.velocity).toBeUndefined();
      expect(result.timing!.value).toBe(0.05);
    });

    it("resets pitch when specified again", () => {
      const modString = `C3: velocity += 10
C#3: velocity += 20`;
      const result1 = evaluateTransform(modString, {
        ...createContext(),
        pitch: 60,
      });

      expect(result1.velocity!.value).toBe(10);

      const result2 = evaluateTransform(modString, {
        ...createContext(),
        pitch: 61,
      });

      expect(result2.velocity!.value).toBe(20);
    });

    it("applies transform to pitch within range", () => {
      const result = evaluateTransform("C3-C5: velocity += 10", {
        ...createContext(),
        pitch: 72, // C4 is within C3-C5
      });

      expect(result.velocity!.value).toBe(10);
    });

    it("applies transform to pitch at range start", () => {
      const result = evaluateTransform("C3-C5: velocity += 10", {
        ...createContext(),
        pitch: 60, // C3 is at start
      });

      expect(result.velocity!.value).toBe(10);
    });

    it("applies transform to pitch at range end", () => {
      const result = evaluateTransform("C3-C5: velocity += 10", {
        ...createContext(),
        pitch: 84, // C5 is at end
      });

      expect(result.velocity!.value).toBe(10);
    });

    it("skips transform for pitch below range", () => {
      const result = evaluateTransform("C3-C5: velocity += 10", {
        ...createContext(),
        pitch: 59, // B2 is below C3
      });

      expect(result).toStrictEqual({});
    });

    it("skips transform for pitch above range", () => {
      const result = evaluateTransform("C3-C5: velocity += 10", {
        ...createContext(),
        pitch: 85, // C#5 is above C5
      });

      expect(result).toStrictEqual({});
    });

    it("does not carry a pitch range to later lines (per-line, no sticky)", () => {
      // A note OUTSIDE C3-C5: the first line is skipped, but the unselected second
      // line still applies. A pitch range does not persist to later lines.
      const result = evaluateTransform(
        "C3-C5: velocity += 10\ntiming += 0.05",
        {
          ...createContext(),
          pitch: 96, // C7, outside C3-C5
        },
      );

      expect(result.velocity).toBeUndefined();
      expect(result.timing!.value).toBe(0.05);
    });

    it("updates pitch range when specified again", () => {
      const modString = `C3-C5: velocity += 10
G4-G5: velocity += 20`;

      const result1 = evaluateTransform(modString, {
        ...createContext(),
        pitch: 72, // C4 in first range
      });

      expect(result1.velocity!.value).toBe(10);

      const result2 = evaluateTransform(modString, {
        ...createContext(),
        pitch: 91, // G5 in second range
      });

      expect(result2.velocity!.value).toBe(20);

      const result3 = evaluateTransform(modString, {
        ...createContext(),
        pitch: 76, // E4 in first range but not second
      });

      expect(result3.velocity!.value).toBe(10);
    });
  });

  describe("time range filtering", () => {
    it("applies transform within time range", () => {
      const result = evaluateTransform("1|1-2|1: velocity += 10", {
        ...createContext(),
        bar: 1,
        beat: 2,
      });

      expect(result.velocity!.value).toBe(10);
    });

    it("skips transform outside time range (before)", () => {
      const result = evaluateTransform("2|1-3|1: velocity += 10", {
        ...createContext(),
        bar: 1,
        beat: 4,
      });

      expect(result).toStrictEqual({});
    });

    it("skips transform outside time range (after)", () => {
      const result = evaluateTransform("1|1-2|1: velocity += 10", {
        ...createContext(),
        bar: 3,
        beat: 1,
      });

      expect(result).toStrictEqual({});
    });

    it("applies at range boundaries", () => {
      const modString = "1|1-2|4: velocity += 10";

      const atStart = evaluateTransform(modString, {
        ...createContext(),
        bar: 1,
        beat: 1,
      });

      expect(atStart.velocity!.value).toBe(10);

      const atEnd = evaluateTransform(modString, {
        ...createContext(),
        bar: 2,
        beat: 4,
      });

      expect(atEnd.velocity!.value).toBe(10);
    });

    // Regression: when a caller supplies only `position` (no bar/beat) — as the
    // exported evaluateTransform() permits — a time-range selector must still be
    // enforced from `position`, not silently fall through to the whole clip.
    describe("enforces selectors from position when bar/beat absent", () => {
      it("skips a note whose position is outside the range", () => {
        const result = evaluateTransform("2|1-3|1: velocity += 20", {
          ...createContext({ position: 0 }), // bar 1 — before the 2|1-3|1 range
        });

        expect(result).toStrictEqual({});
      });

      it("applies to a note whose position is inside the range", () => {
        const result = evaluateTransform("2|1-3|1: velocity += 20", {
          ...createContext({ position: 5 }), // bar 2, beat 2 — inside the range
        });

        expect(result.velocity!.value).toBe(20);
      });
    });

    // range bounds use the same bar|beat dialect as note positions,
    // including ±n note-value offsets resolved meter-relative to the denominator.
    describe("n-offset bounds (meter-relative)", () => {
      it("includes a note at or past a +n start bound", () => {
        // 4/4: 1|1+n/12 start bound = beat 1.333; note at beat 1.5 is inside.
        const result = evaluateTransform("1|1+n/12-2|1: velocity += 10", {
          ...createContext(),
          bar: 1,
          beat: 1.5,
        });

        expect(result.velocity!.value).toBe(10);
      });

      it("excludes a note before a +n start bound", () => {
        // 4/4: beat 1.2 is before the 1.333 bound.
        const result = evaluateTransform("1|1+n/12-2|1: velocity += 10", {
          ...createContext(),
          bar: 1,
          beat: 1.2,
        });

        expect(result).toStrictEqual({});
      });

      it("moves the boundary with the meter (same bound, same note, flips)", () => {
        // Identical range string and note beat 1.5; only the meter differs.
        // n/12 = 1/3 beat in 4/4 → start 1.333 (note 1.5 inside),
        //        but 2/3 beat in 6/8 → start 1.667 (note 1.5 outside).
        const range = "1|1+n/12-2|1: velocity += 10";

        const in44 = evaluateTransform(range, {
          ...createContext({ denominator: 4 }),
          bar: 1,
          beat: 1.5,
        });
        const in68 = evaluateTransform(range, {
          ...createContext({ denominator: 8 }),
          bar: 1,
          beat: 1.5,
        });

        expect(in44.velocity!.value).toBe(10); // inside in 4/4
        expect(in68).toStrictEqual({}); // outside in 6/8
      });
    });

    // A `+n` offset can push a bound's beat past the bar without folding into the
    // bar number (the offset borrows down across bar lines, never up). Membership
    // must be decided in the same absolute musical beats the bound normalizes to,
    // not a raw per-component bar/beat compare — otherwise a note in a later bar
    // is wrongly admitted just because its bar number exceeds the bound's, even
    // when its absolute position is before the (overflowed) start.
    describe("offset bound that overflows the bar (non-4/4)", () => {
      // 6/8: a bar is 6 musical beats. `1|4+n/2` = beat 4 + a half note (4 eighth
      // beats) = beat 8 = bar 2 beat 2 (absolute musical beat 7).
      const range = "1|4+n/2-3|1: velocity += 10";

      it("excludes a note in a later bar that is before the overflowed start", () => {
        // Note at 2|1 (absolute beat 6) is before the real start at beat 7, even
        // though its bar (2) is past the bound's bar (1). The old raw compare
        // (bar 2 > bound bar 1) wrongly included it.
        const result = evaluateTransform(range, {
          ...createContext({ numerator: 6, denominator: 8 }),
          bar: 2,
          beat: 1,
        });

        expect(result).toStrictEqual({});
      });

      it("includes a note once it reaches the overflowed start beat", () => {
        // Note at 2|2 (absolute beat 7) is exactly the normalized start.
        const result = evaluateTransform(range, {
          ...createContext({ numerator: 6, denominator: 8 }),
          bar: 2,
          beat: 2,
        });

        expect(result.velocity!.value).toBe(10);
      });
    });
  });

  // A bare bar|beat point (`4|3.5`) targets only the note starting at exactly
  // that position — desugars to a degenerate inclusive range [point, point].
  describe("time point selector (bare bar|beat)", () => {
    it("applies to a note starting exactly at the point", () => {
      const result = evaluateTransform("2|3: velocity += 10", {
        ...createContext(),
        bar: 2,
        beat: 3,
      });

      expect(result.velocity!.value).toBe(10);
    });

    it("skips a note before the point", () => {
      const result = evaluateTransform("2|3: velocity += 10", {
        ...createContext(),
        bar: 2,
        beat: 2.5,
      });

      expect(result).toStrictEqual({});
    });

    it("skips a note after the point", () => {
      const result = evaluateTransform("2|3: velocity += 10", {
        ...createContext(),
        bar: 2,
        beat: 3.5,
      });

      expect(result).toStrictEqual({});
    });

    it("matches a sub-beat decimal point exactly", () => {
      const onPoint = evaluateTransform("4|3.5: velocity += 10", {
        ...createContext(),
        bar: 4,
        beat: 3.5,
      });

      expect(onPoint.velocity!.value).toBe(10);

      const offPoint = evaluateTransform("4|3.5: velocity += 10", {
        ...createContext(),
        bar: 4,
        beat: 3,
      });

      expect(offPoint).toStrictEqual({});
    });

    it("pairs with a pitch selector in either order", () => {
      const ctx = { ...createContext(), pitch: 60, bar: 2, beat: 3 };

      expect(
        evaluateTransform("C3 2|3: velocity += 10", ctx).velocity!.value,
      ).toBe(10);
      expect(
        evaluateTransform("2|3 C3: velocity += 10", ctx).velocity!.value,
      ).toBe(10);
    });
  });

  describe("combined pitch and time filtering", () => {
    it("applies when both pitch and time match", () => {
      const result = evaluateTransform("C3 1|1-2|1: velocity += 10", {
        ...createContext(),
        pitch: 60,
        bar: 1,
        beat: 2,
      });

      expect(result.velocity!.value).toBe(10);
    });

    it("skips when pitch matches but time doesn't", () => {
      const result = evaluateTransform("C3 1|1-2|1: velocity += 10", {
        ...createContext(),
        pitch: 60,
        bar: 3,
        beat: 1,
      });

      expect(result).toStrictEqual({});
    });

    it("skips when time matches but pitch doesn't", () => {
      const result = evaluateTransform("C3 1|1-2|1: velocity += 10", {
        ...createContext(),
        pitch: 61,
        bar: 1,
        beat: 2,
      });

      expect(result).toStrictEqual({});
    });
  });

  describe("operators", () => {
    it("returns add operator for += syntax", () => {
      const result = evaluateTransform("velocity += 10", createContext());

      expect(result.velocity!.operator).toBe("add");
    });

    it("returns set operator for = syntax", () => {
      const result = evaluateTransform("velocity = 64", createContext());

      expect(result.velocity!.operator).toBe("set");
    });
  });

  describe("note property variables", () => {
    const noteProps = {
      pitch: 60,
      start: 2.5,
      velocity: 100,
      deviation: 10,
      duration: 0.5,
      probability: 0.8,
    };

    it("evaluates note.pitch variable", () => {
      const result = evaluateTransform(
        "velocity += note.pitch",
        createContext(),
        noteProps,
      );

      expect(result.velocity!.value).toBe(60);
    });

    it("evaluates note.start variable", () => {
      const result = evaluateTransform(
        "velocity += note.start * 10",
        createContext(),
        noteProps,
      );

      expect(result.velocity!.value).toBe(25);
    });

    it("evaluates note.velocity variable", () => {
      const result = evaluateTransform(
        "duration += note.velocity / 100",
        createContext(),
        noteProps,
      );

      expect(result.duration!.value).toBe(1);
    });

    it("evaluates note.deviation variable", () => {
      const result = evaluateTransform(
        "velocity += note.deviation",
        createContext(),
        noteProps,
      );

      expect(result.velocity!.value).toBe(10);
    });

    it("evaluates note.duration variable", () => {
      const result = evaluateTransform(
        "probability += note.duration",
        createContext(),
        noteProps,
      );

      expect(result.probability!.value).toBe(0.5);
    });

    it("evaluates note.probability variable", () => {
      const result = evaluateTransform(
        "velocity += note.probability * 20",
        createContext(),
        noteProps,
      );

      expect(result.velocity!.value).toBe(16);
    });

    it("allows self-reference: velocity based on note.velocity", () => {
      const result = evaluateTransform(
        "velocity = note.velocity / 2",
        createContext(),
        noteProps,
      );

      expect(result.velocity!.value).toBe(50);
    });

    it("combines variables in arithmetic expressions", () => {
      const result = evaluateTransform(
        "velocity += note.pitch + note.deviation",
        createContext(),
        noteProps,
      );

      expect(result.velocity!.value).toBe(70);
    });

    it("uses variables with functions", () => {
      const result = evaluateTransform(
        "velocity += note.velocity * cos(n/4)",
        createContext(),
        noteProps,
      );

      expect(result.velocity!.value).toBeCloseTo(100, 5);
    });

    it("uses variables in complex expressions", () => {
      const result = evaluateTransform(
        "velocity = (note.pitch / 127) * 100",
        createContext(),
        noteProps,
      );

      expect(result.velocity!.value).toBeCloseTo(47.24, 2);
    });

    it("uses multiple variables in same expression", () => {
      const result = evaluateTransform(
        "duration = note.duration * note.probability",
        createContext(),
        noteProps,
      );

      expect(result.duration!.value).toBe(0.4);
    });

    it("uses variables in parenthesized expressions", () => {
      const result = evaluateTransform(
        "velocity = (note.pitch + note.deviation) * 2",
        createContext(),
        noteProps,
      );

      expect(result.velocity!.value).toBe(140);
    });

    it("uses variables with pitch filtering", () => {
      const result = evaluateTransform(
        "C3: velocity = note.velocity / 2",
        {
          ...createContext(),
          pitch: 60,
        },
        noteProps,
      );

      expect(result.velocity!.value).toBe(50);
    });

    it("uses variables with time range filtering", () => {
      const result = evaluateTransform(
        "1|1-2|1: velocity = note.pitch",
        {
          ...createContext(),
          bar: 1,
          beat: 2,
        },
        noteProps,
      );

      expect(result.velocity!.value).toBe(60);
    });

    it("throws error for undefined variable", () => {
      expect(() =>
        evaluateTransform("velocity += note.invalid", createContext(), {}),
      ).toThrow(/transform syntax error/);
    });

    it("handles variables in ramp function arguments", () => {
      const result = evaluateTransform(
        "velocity = ramp(0, note.velocity)",
        createContext({ position: 2, clipTimeRange: { start: 0, end: 4 } }),
        noteProps,
      );

      expect(result.velocity!.value).toBe(50); // ramp at 0.5 phase
    });

    it("handles variables in waveform phase offset", () => {
      const result = evaluateTransform(
        "velocity += cos(n/4, note.probability)",
        createContext(),
        noteProps,
      );

      // cos(phase 0 + offset 0.8)
      expect(result.velocity!.value).toBeCloseTo(
        Math.cos(2 * Math.PI * 0.8),
        5,
      );
    });

    it("uses a non-constant function as waveform period", () => {
      const result = evaluateTransform(
        "velocity += cos(rand(4, 4))",
        createContext({ position: 2 }), // halfway through the period
        noteProps,
      );

      // position 2 / period 4 = phase 0.5
      // cos(0.5) = -1
      expect(result.velocity!.value).toBeCloseTo(-1.0, 5);
    });

    it("uses a non-constant expression as waveform period", () => {
      const result = evaluateTransform(
        "velocity += cos(rand(4, 4) / 2)",
        createContext({ position: 1 }),
        noteProps,
      );

      // rand(4, 4) / 2 = 2
      // position 1 / period 2 = phase 0.5 → cos(0.5) = -1
      expect(result.velocity!.value).toBeCloseTo(-1.0, 5);
    });

    it("takes a zero non-constant period as phase 0", () => {
      const result = evaluateTransform(
        "velocity += cos(rand(0, 0))",
        createContext(),
        noteProps,
      );

      // rand(0, 0) = 0, so every note samples phase 0
      expect(result.velocity!.value).toBe(1);
    });
  });

  // Whole-bar wildcard (`N|*`, `A|*-B|*`) and the `-<` exclusive-end marker all
  // produce half-open ranges, so a note that lands exactly on the next bar's
  // downbeat is NOT selected. This is the fix for "delete bar 3" overshooting
  // into the first note of bar 4. The default `start-end` range stays inclusive.
  describe("half-open range bounds", () => {
    const inRange = (transform: string, bar: number, beat: number) =>
      evaluateTransform(transform, { ...createContext(), bar, beat }).velocity
        ?.value === 10;

    describe("whole-bar wildcard N|*", () => {
      const t = "3|*: velocity += 10";

      it("includes the bar's downbeat and interior", () => {
        expect(inRange(t, 3, 1)).toBe(true);
        expect(inRange(t, 3, 4.5)).toBe(true);
      });

      it("excludes the next bar's downbeat (no spill onto 4|1)", () => {
        expect(inRange(t, 4, 1)).toBe(false);
      });

      it("excludes notes before the bar", () => {
        expect(inRange(t, 2, 4)).toBe(false);
      });

      it("is meter-aware: in 3/4 the bar ends at beat 3, 4|1 still excluded", () => {
        const at33 = evaluateTransform(t, {
          ...createContext({ numerator: 3, denominator: 4 }),
          bar: 3,
          beat: 3,
        });
        const at41 = evaluateTransform(t, {
          ...createContext({ numerator: 3, denominator: 4 }),
          bar: 4,
          beat: 1,
        });

        expect(at33.velocity?.value).toBe(10);
        expect(at41).toStrictEqual({});
      });
    });

    describe("whole-bar span A|*-B|*", () => {
      const t = "1|*-3|*: velocity += 10";

      it("includes every bar in the span", () => {
        expect(inRange(t, 1, 1)).toBe(true);
        expect(inRange(t, 2, 3)).toBe(true);
        expect(inRange(t, 3, 4.99)).toBe(true);
      });

      it("excludes the downbeat after the span", () => {
        expect(inRange(t, 4, 1)).toBe(false);
      });
    });

    describe("exclusive-end marker -<", () => {
      it("excludes the end bound", () => {
        const t = "3|1-<4|1: velocity += 10";

        expect(inRange(t, 3, 2)).toBe(true);
        expect(inRange(t, 4, 1)).toBe(false);
      });

      it("works for sub-bar half-open ranges", () => {
        // beats 2-3 of bar 1: includes 1|2 and 1|3, excludes 1|4.
        const t = "1|2-<1|4: velocity += 10";

        expect(inRange(t, 1, 2)).toBe(true);
        expect(inRange(t, 1, 3)).toBe(true);
        expect(inRange(t, 1, 4)).toBe(false);
      });

      it("default range stays inclusive of the end bound", () => {
        const t = "3|1-4|1: velocity += 10";

        expect(inRange(t, 4, 1)).toBe(true);
      });
    });

    describe("whole bar mixed with a beat", () => {
      const inMeter = (
        transform: string,
        numerator: number,
        denominator: number,
        bar: number,
        beat: number,
      ) =>
        evaluateTransform(transform, {
          ...createContext({ numerator, denominator }),
          bar,
          beat,
        }).velocity?.value === 10;

      it("A|*-<B|beat runs from bar A's downbeat and stops before the beat", () => {
        const t = "1|*-<2|3: velocity += 10";

        expect(inRange(t, 1, 1)).toBe(true);
        expect(inRange(t, 2, 2.99)).toBe(true);
        expect(inRange(t, 2, 3)).toBe(false);
      });

      it("A|beat-B|* runs from the beat through the end of bar B", () => {
        const t = "1|3-2|*: velocity += 10";

        expect(inRange(t, 1, 2.99)).toBe(false);
        expect(inRange(t, 1, 3)).toBe(true);
        expect(inRange(t, 2, 4.99)).toBe(true);
        expect(inRange(t, 3, 1)).toBe(false);
      });

      it("follows the meter", () => {
        const through = "1|3-2|*: velocity += 10";
        const before = "1|*-<2|5: velocity += 10";

        expect(inMeter(through, 3, 4, 2, 3.75)).toBe(true);
        expect(inMeter(through, 3, 4, 3, 1)).toBe(false);
        expect(inMeter(through, 6, 8, 2, 6.5)).toBe(true);
        expect(inMeter(through, 6, 8, 3, 1)).toBe(false);
        expect(inMeter(before, 6, 8, 2, 4.5)).toBe(true);
        expect(inMeter(before, 6, 8, 2, 5)).toBe(false);
      });
    });

    describe("wildcard combined with a pitch lane", () => {
      const t = "C1 3|*: velocity += 10";
      const inRangePitched = (bar: number, beat: number, pitch: number) =>
        evaluateTransform(t, { ...createContext(), bar, beat, pitch }).velocity
          ?.value === 10;

      it("selects the lane within the bar, excludes other lanes and the next downbeat", () => {
        expect(inRangePitched(3, 1, 36)).toBe(true); // C1 in bar 3
        expect(inRangePitched(3, 1, 38)).toBe(false); // D1 filtered by pitch
        expect(inRangePitched(4, 1, 36)).toBe(false); // C1 on 4|1 filtered by time
      });
    });
  });
});
