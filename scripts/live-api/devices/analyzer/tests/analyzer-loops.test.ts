// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  type ClockedAnalyzer,
  clockedAnalyzer,
} from "./helpers/analyzer-clock-test-helpers.ts";
import {
  SONG,
  barOf,
  levelOf,
  wrongLevel,
} from "./helpers/analyzer-song-test-helpers.ts";

// These run every sample of the audio, which is slow with coverage on.
describe("analyzer timing in loops and jumps", { timeout: 20_000 }, () => {
  it.each([
    ["on a beat", 8, 16, 0],
    ["on a beat, one bar long", 8, 12, 0],
    ["off the beat", 4.3, 9.7, 0],
    ["starting outside it", 4, 12, -3],
  ])(
    "files each pass of a loop %s under its own bars",
    (_, from, to, offset) => {
      const analyzer = clockedAnalyzer(SONG);
      const passMs = (to - from) * 500;
      let startMs = 1000 - offset * 500;

      analyzer.play({
        startMs: 1000,
        endMs: startMs + passMs,
        fromBeats: from + offset,
      });

      for (let pass = 2; pass <= 4; pass++) {
        startMs += passMs;
        analyzer.play({
          startMs,
          endMs: startMs + passMs - (pass === 4 ? 700 : 0),
          fromBeats: from,
          carriesOn: true,
        });
      }

      analyzer.runTo(startMs + passMs + 1000);

      const filed = analyzer.filed();

      expect(filed.map(({ bar }) => bar)).not.toContain(Math.ceil(to / 4));
      expect(filed.length).toBeGreaterThan(0);

      for (const bar of filed) {
        expect(wrongLevel(bar, levelOf(bar.bar))).toBeNull();
      }
    },
  );

  // The ramp carries on over such a wrap, so one piece holds both sides of it and
  // is left out. The bar it ends must still be filed, from its other beats.
  describe.each([64, 32])(
    "in a loop whole beats long, between beats, vectors of %i",
    (vector) => {
      // Three passes, then into the fourth: nothing has stopped yet.
      function looped(from: number, to: number): ClockedAnalyzer {
        const analyzer = clockedAnalyzer({ ...SONG, vector });
        const passMs = (to - from) * 500;

        for (let pass = 0; pass < 4; pass++) {
          analyzer.play({
            startMs: 1000 + pass * passMs,
            endMs: 1000 + (pass + 1) * passMs,
            fromBeats: from,
            carriesOn: pass > 0,
          });
        }

        analyzer.runTo(1000 + 3 * passMs + 100);

        return analyzer;
      }

      it("files the bar the loop ends in", () => {
        const analyzer = looped(4.5, 11.5);

        // Beats 5 to 8, and 8 to 11.
        for (const bar of [2, 3]) {
          const filed = barOf(analyzer, bar);

          expect(wrongLevel(filed, levelOf(bar - 1))).toBeNull();
          expect(filed?.seconds).toBeCloseTo(1.5, 1);
        }
      });

      it("files each pass of a loop inside one bar", () => {
        const analyzer = clockedAnalyzer({ ...SONG, vector });

        // All of bar 2, then beats 4.5 to 6.5 of it over and over.
        analyzer.play({ startMs: 1000, endMs: 3000, fromBeats: 4 });

        for (let pass = 0; pass < 4; pass++) {
          analyzer.play({
            startMs: 3000 + pass * 1000,
            endMs: 4000 + pass * 1000,
            fromBeats: 4.5,
            carriesOn: true,
          });
        }

        analyzer.runTo(3900);
        expect(barOf(analyzer, 2)?.seconds).toBeCloseTo(2, 1);

        // Beat 5 to 6 of the latest pass.
        analyzer.runTo(6100);
        expect(wrongLevel(barOf(analyzer, 2), levelOf(1))).toBeNull();
        expect(barOf(analyzer, 2)?.seconds).toBeCloseTo(0.5, 1);
      });
    },
  );

  // From, to (beats), and the sample rate.
  const LOOPS: Array<[string, [number, number], number, number, number]> = [
    // Every wrap, or every other one, lands on the start of a vector.
    ["7/8 on a beat it leaves from off one", [7, 8], 0, 10.5, 48_000],
    ["7/8 at 96 kHz", [7, 8], 0, 10.5, 96_000],
    ["4/4 from an eighth-note triplet", [4, 4], 4 + 1 / 3, 12, 48_000],
    // The wraps land inside one.
    ["4/4 on the beat", [4, 4], 4, 12, 44_100],
    ["7/8 at 44.1 kHz", [7, 8], 0, 10.5, 44_100],
    // The ramp shows no jump at all: only the position does.
    ["4/4, whole beats long, between beats", [4, 4], 4.5, 12.5, 44_100],
  ];

  describe.each(
    LOOPS.flatMap(([name, ...loop]) =>
      [64, 32].map((vector) => [name, vector, ...loop] as const),
    ),
  )("over the wrap of a loop in %s, vectors of %i", (...loop) => {
    const [, vector, [numerator, denominator], from, to, rate] = loop;
    const bar = (numerator * 4) / denominator;

    // The peak of one bar after each of four wraps.
    function peaks(level: (beats: number) => number, of: number): number[] {
      const analyzer = clockedAnalyzer({
        ...SONG,
        numerator,
        denominator,
        rate,
        vector,
        level,
      });
      const passMs = (to - from) * 500;

      return [0, 1, 2, 3, 4].map((pass) => {
        analyzer.play({
          startMs: 1000 + pass * passMs,
          endMs: 1000 + (pass + 1) * passMs,
          fromBeats: from,
          carriesOn: pass > 0,
        });
        analyzer.runTo(1000 + pass * passMs + bar * 500 + 200);

        return barOf(analyzer, of)?.peak ?? -1;
      });
    }

    it("leaks nothing of its loud end into its start", () => {
      const first = Math.floor(from / bar) + 1;
      const heard = peaks((at) => (at >= to - bar ? 0.5 : 0.0001), first);

      for (const peak of heard) {
        expect(peak).toBeCloseTo(0.0001, 5);
      }
    });

    it("leaks nothing of its loud start into its end", () => {
      const last = Math.ceil(to / bar);
      const loudTo = (Math.floor(from / bar) + 1) * bar;
      const heard = peaks((at) => (at < loudTo ? 0.5 : 0.0001), last);

      // All this loop plays of its last bar is in the piece that holds both
      // sides of the wrap, so that bar is never filed.
      const unheard =
        from % 1 !== 0 && (to - from) % 1 === 0 && to % bar < 4 / denominator;

      for (const peak of heard.slice(1)) {
        expect(peak).toBeLessThan(0.00011);
        expect(peak > 0).toBe(!unheard);
      }
    });
  });

  it.each([64, 32])(
    "hears a loop from its very start, where a kick's click is, with vectors of %i",
    (vector) => {
      const analyzer = clockedAnalyzer({
        ...SONG,
        numerator: 7,
        denominator: 8,
        vector,
      });

      for (let pass = 0; pass < 4; pass++) {
        const startMs = 1000 + pass * 5250;

        analyzer.play({
          startMs,
          endMs: startMs + 5250,
          fromBeats: 0,
          carriesOn: pass > 0,
        });
        analyzer.runTo(startMs + 1950);

        // The first is short of nothing, but may hold a vector of silence.
        expect(barOf(analyzer, 1)?.seconds).toBeGreaterThan(1.7499);
      }
    },
  );

  // The wraps land inside a vector at 44.1 kHz, on the start of one at 48.
  it.each([
    [44_100, 64],
    [44_100, 32],
    [48_000, 64],
    [48_000, 32],
  ])(
    "hears a click at the very start of a loop, at %i Hz with vectors of %i",
    (rate, vector) => {
      const analyzer = clockedAnalyzer({
        ...SONG,
        numerator: 7,
        denominator: 8,
        rate,
        vector,
        // One millisecond.
        level: (beats) => (beats < 0.002 ? 0.5 : 0.01),
      });

      for (let pass = 0; pass < 4; pass++) {
        const startMs = 1000 + pass * 5250;

        analyzer.play({
          startMs,
          endMs: startMs + 5250,
          fromBeats: 0,
          carriesOn: pass > 0,
        });
        analyzer.runTo(startMs + 1950);
        expect(barOf(analyzer, 1)?.peak, `pass ${pass + 1}`).toBeCloseTo(0.5);
      }
    },
  );

  it("leaks nothing over a jump into a faster tempo", () => {
    for (let shift = 0; shift < 10; shift++) {
      const analyzer = clockedAnalyzer({
        ...SONG,
        numerator: 7,
        denominator: 8,
        level: (beats) => (beats < 3.5 ? 0.0001 : 0.5),
      });
      // Over a vector's length, in all.
      const jumpMs = 1750 + shift * 0.14;

      analyzer.play({ startMs: 0, endMs: jumpMs, fromBeats: 7 });
      analyzer.play({
        startMs: jumpMs,
        endMs: jumpMs + 3000,
        fromBeats: 0,
        tempo: 140,
        carriesOn: true,
      });
      analyzer.runTo(jumpMs + 1700);

      expect(barOf(analyzer, 1)?.peak, `shift ${shift}`).toBeCloseTo(0.0001, 5);
    }
  });
});
