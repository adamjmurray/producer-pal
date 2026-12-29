// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { clockedListener } from "./helpers/listener-clock-test-helpers.ts";
import {
  SONG,
  barOf,
  levelOf,
  wrongLevel,
} from "./helpers/listener-song-test-helpers.ts";

// These run every sample of the audio, which is slow with coverage on.
describe("listener timing in loops and jumps", { timeout: 20_000 }, () => {
  it.each([
    ["on a beat", 8, 16, 0],
    ["on a beat, one bar long", 8, 12, 0],
    ["off the beat", 4.3, 9.7, 0],
    ["starting outside it", 4, 12, -3],
  ])(
    "files each pass of a loop %s under its own bars",
    (_, from, to, offset) => {
      const listener = clockedListener(SONG);
      const passMs = (to - from) * 500;
      let startMs = 1000 - offset * 500;

      listener.play({
        startMs: 1000,
        endMs: startMs + passMs,
        fromBeats: from + offset,
      });

      for (let pass = 2; pass <= 4; pass++) {
        startMs += passMs;
        listener.play({
          startMs,
          endMs: startMs + passMs - (pass === 4 ? 700 : 0),
          fromBeats: from,
          carriesOn: true,
        });
      }

      listener.runTo(startMs + passMs + 1000);

      const filed = listener.filed();

      expect(filed.map(({ bar }) => bar)).not.toContain(Math.ceil(to / 4));
      expect(filed.length).toBeGreaterThan(0);

      for (const bar of filed) {
        expect(wrongLevel(bar, levelOf(bar.bar))).toBeNull();
      }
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
      const listener = clockedListener({
        ...SONG,
        numerator,
        denominator,
        rate,
        vector,
        level,
      });
      const passMs = (to - from) * 500;

      return [0, 1, 2, 3, 4].map((pass) => {
        listener.play({
          startMs: 1000 + pass * passMs,
          endMs: 1000 + (pass + 1) * passMs,
          fromBeats: from,
          carriesOn: pass > 0,
        });
        listener.runTo(1000 + pass * passMs + bar * 500 + 200);

        return barOf(listener, of)?.peak ?? -1;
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

      // It may also not be filed at all.
      for (const peak of heard.slice(1)) {
        expect(peak).toBeLessThan(0.00011);
      }
    });
  });

  it.each([64, 32])(
    "hears a loop from its very start, where a kick's click is, with vectors of %i",
    (vector) => {
      const listener = clockedListener({
        ...SONG,
        numerator: 7,
        denominator: 8,
        vector,
      });

      for (let pass = 0; pass < 4; pass++) {
        const startMs = 1000 + pass * 5250;

        listener.play({
          startMs,
          endMs: startMs + 5250,
          fromBeats: 0,
          carriesOn: pass > 0,
        });
        listener.runTo(startMs + 1950);

        // The first is short of nothing, but may hold a vector of silence.
        expect(barOf(listener, 1)?.seconds).toBeGreaterThan(1.7499);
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
      const listener = clockedListener({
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

        listener.play({
          startMs,
          endMs: startMs + 5250,
          fromBeats: 0,
          carriesOn: pass > 0,
        });
        listener.runTo(startMs + 1950);
        expect(barOf(listener, 1)?.peak, `pass ${pass + 1}`).toBeCloseTo(0.5);
      }
    },
  );

  it("leaks nothing over a jump into a faster tempo", () => {
    for (let shift = 0; shift < 10; shift++) {
      const listener = clockedListener({
        ...SONG,
        numerator: 7,
        denominator: 8,
        level: (beats) => (beats < 3.5 ? 0.0001 : 0.5),
      });
      // Over a vector's length, in all.
      const jumpMs = 1750 + shift * 0.14;

      listener.play({ startMs: 0, endMs: jumpMs, fromBeats: 7 });
      listener.play({
        startMs: jumpMs,
        endMs: jumpMs + 3000,
        fromBeats: 0,
        tempo: 140,
        carriesOn: true,
      });
      listener.runTo(jumpMs + 1700);

      expect(barOf(listener, 1)?.peak, `shift ${shift}`).toBeCloseTo(0.0001, 5);
    }
  });
});
