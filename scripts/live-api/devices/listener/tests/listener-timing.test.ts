// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  type ClockedListener,
  type Play,
  clockedListener,
} from "./listener-clock-test-helpers.ts";
import { constant } from "./listener-rig-test-helpers.ts";

/** 128, 512 and 2048 samples at 44.1 kHz. */
const BLOCKS_MS = [2.9, 11.6, 46.4];
const METERS: Array<[number, number]> = [
  [4, 4],
  [3, 4],
  [7, 8],
  [12, 8],
];
/** Plays of these lengths, in beats of the meter. */
const LENGTHS = [1, 2, 5, 9];
const ROUNDS = 12;

interface Case {
  listener: ClockedListener;
  plays: Play[];
  /** How far past its start a play can be cut: a late report and a long audio
   * block together outlast the measuring delay */
  lateMs: number;
  /** The bar one play sounded at a time, 0-based and in fractions */
  barAt: (play: Play, ms: number) => number;
}

/**
 * @param listener - The listener
 * @returns Whether it says it is still playing or filing
 */
function isBusy(listener: ClockedListener): boolean {
  const status = listener.ask({ op: "listener_status" });

  return status?.playing === true || status?.filing === true;
}

/**
 * @param seed - Any whole number
 * @returns Numbers from 0 to 1, the same ones for the same seed
 */
function randomFrom(seed: number): () => number {
  let state = seed;

  return () => {
    state = (state * 48_271) % 2_147_483_647;

    return state / 2_147_483_647;
  };
}

/**
 * Three plays, one after the other, each from right on a beat.
 * @param seed - Picks the plays, the tempo and the delays
 * @param blockMs - Audio block length
 * @param meter - The time signature
 * @returns The listener, still to be run, and the plays queued on it
 */
function threePlays(
  seed: number,
  blockMs: number,
  meter: [number, number],
): Case {
  const random = randomFrom(seed);
  const pick = (from: number, to: number): number =>
    from + random() * (to - from);
  const [numerator, denominator] = meter;
  const tempo = pick(60, 180);
  const lagMs = pick(5, 40);
  const listener = clockedListener({
    numerator,
    denominator,
    tempo,
    blockMs,
    lagMs,
  });
  const beat = 4 / denominator;
  const beatMs = (beat * 60_000) / tempo;
  const plays: Play[] = [];
  let startMs = 1000;

  for (let i = 0; i < 3; i++) {
    const beats = LENGTHS[Math.floor(random() * LENGTHS.length)] as number;
    // Producer Pal stops a play up to 40 ms before its end.
    const endMs = startMs + beats * beatMs - pick(0, 40);
    const play = {
      startMs,
      endMs,
      fromBeats: Math.floor(pick(0, 3 * numerator)) * beat,
    };

    plays.push(play);
    listener.play(play);
    startMs = endMs + pick(100, 600);
  }

  return {
    listener,
    plays,
    lateMs: Math.max(0, lagMs + blockMs - constant("MEASURE_LATE_MS")),
    barAt: (play, ms) =>
      (play.fromBeats + ((ms - play.startMs) * tempo) / 60_000) /
      (numerator * beat),
  };
}

const cases = BLOCKS_MS.flatMap((blockMs) =>
  METERS.map((meter) => ({ blockMs, meter, name: meter.join("/") })),
);

describe("listener timing", () => {
  it.each(cases)(
    "files each bar with its own audio: $name, $blockMs ms blocks",
    ({ blockMs, meter }) => {
      for (let seed = 1; seed <= ROUNDS; seed++) {
        const { listener, plays, lateMs, barAt } = threePlays(
          seed,
          blockMs,
          meter,
        );
        const last = plays.at(-1) as Play;

        listener.runTo(last.endMs + 2000);

        const filed = listener.filed();

        expect(filed.length, `seed ${seed}`).toBeGreaterThan(0);

        for (const { bar, fromMs, toMs } of filed) {
          const middle = (fromMs + toMs) / 2;
          const play = plays.findLast(({ startMs }) => startMs <= middle);

          expect(play, `seed ${seed}, bar ${bar + 1}`).toBeDefined();
          expect(
            Math.floor(barAt(play as Play, middle)),
            `seed ${seed}, bar ${bar + 1}`,
          ).toBe(bar);
        }

        // The bar the last play started in holds a hit right on its start.
        const startedIn = Math.floor(barAt(last, last.startMs));
        const first = filed.find(({ bar }) => bar === startedIn);

        expect(first?.fromMs, `seed ${seed}`).toBeLessThanOrEqual(
          last.startMs + lateMs,
        );

        // The bar it stopped in holds it to the end.
        const stoppedIn = Math.floor(barAt(last, last.endMs - 1));
        const heard = filed.find(({ bar }) => bar === stoppedIn);

        expect(heard?.toMs, `seed ${seed}`).toBeGreaterThan(last.endMs - 1);
      }
    },
  );

  it.each(cases)(
    "is done only once the last bar is filed, however busy Max is: $name, $blockMs ms blocks",
    ({ blockMs, meter }) => {
      for (let seed = 1; seed <= ROUNDS; seed++) {
        const { listener, plays } = threePlays(seed, blockMs, meter);
        const { endMs } = plays.at(-1) as Play;

        // Max stops answering soon after the stop, for up to 400 ms.
        listener.busy(endMs + 5 * seed, endMs + 38 * seed);

        let now = endMs;

        do {
          now += 20;
          listener.runTo(now);
        } while (isBusy(listener) && now < endMs + 2000);

        const then = listener.filed();

        listener.runTo(now + 2000);
        expect(listener.filed(), `seed ${seed}`).toStrictEqual(then);
        expect(now - endMs, `seed ${seed}`).toBeLessThan(1000);
      }
    },
  );

  it.each(BLOCKS_MS)(
    "repeats no bar while the device is off, with %d ms blocks",
    (blockMs) => {
      const listener = clockedListener({
        numerator: 4,
        denominator: 4,
        tempo: 120,
        blockMs,
        lagMs: 30,
      });

      // Eight bars of 2 s; off in bar 3, back on in bar 6.
      listener.play({ startMs: 1000, endMs: 17_000, fromBeats: 0 });
      listener.deviceOn(6000, false);
      listener.deviceOn(12_000, true);
      listener.runTo(19_000);

      const bars = listener.filed().map(({ bar }) => bar + 1);

      expect(bars.filter((bar) => bar < 3)).toStrictEqual([1, 2]);
      expect(bars.filter((bar) => bar >= 3 && bar < 6)).toStrictEqual([]);
      expect(bars.filter((bar) => bar > 6)).toStrictEqual([7, 8]);
    },
  );
});
