// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { DEVICE_ID } from "./helpers/listener-live-api-test-helpers.ts";
import {
  type ClockedListener,
  type Play,
  clockedListener,
} from "./helpers/listener-clock-test-helpers.ts";
import {
  SONG,
  barOf,
  levelBy,
  levelOf,
  wrongLevel,
} from "./helpers/listener-song-test-helpers.ts";

/** 128, 512 and 2048 samples at 44.1 kHz. */
const BLOCKS_MS = [2.9, 11.6, 46.4];
const METERS: Array<[number, number]> = [
  [4, 4],
  [3, 4],
  [7, 8],
  [12, 8],
  [5, 16],
];
/** Plays of these lengths, in beats of the meter. */
const LENGTHS = [1, 2, 5, 9];
const ROUNDS = 6;

interface Heard {
  absBands: Record<string, number>;
  width: Record<string, number | string | null>;
  tilt: number;
  lufs: number;
  peak: number;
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

interface Case {
  listener: ClockedListener;
  plays: Play[];
  /** Beats per bar, and ms per beat of the song */
  bar: number;
  beatMs: number;
}

/**
 * Three plays, one after the other: two from on a beat, one from anywhere.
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
  const beat = 4 / denominator;
  const bar = numerator * beat;
  // Every other song at 120 BPM and 48 kHz, where each beat starts a vector.
  const tempo = seed % 2 === 0 ? 120 : pick(60, 200);
  const listener = clockedListener({
    ...SONG,
    // Every third song has something ahead of the device that delays it.
    latency: seed % 3 === 0 ? 3000 : 0,
    vector: seed % 6 > 2 ? 32 : 64,
    numerator,
    denominator,
    tempo,
    rate: seed % 2 === 0 ? 48_000 : 44_100,
    blockMs,
    lagMs: pick(5, 40),
    level: levelBy(bar),
  });
  const beatMs = 60_000 / tempo;
  const plays: Play[] = [];
  let startMs = 1000;

  for (let i = 0; i < 3; i++) {
    const beats = LENGTHS[Math.floor(random() * LENGTHS.length)] as number;
    // A play ends from 40 ms before its end to 30 ms past it.
    const endMs = startMs + beats * beat * beatMs + pick(-40, 30);
    const from = Math.floor(pick(0, 3 * numerator)) * beat;
    const play = {
      startMs,
      endMs,
      fromBeats: i === 1 ? from + pick(0, beat) : from,
    };

    plays.push(play);
    listener.play(play);
    startMs = endMs + pick(100, 600);
  }

  return { listener, plays, bar, beatMs };
}

/**
 * @param from - Where a play starts, in beats
 * @param to - Where it stops
 * @param bar - The length of a bar
 * @returns Each bar it plays, 0-based, and how many beats of it
 */
function beatsPerBar(
  from: number,
  to: number,
  bar: number,
): Array<[number, number]> {
  const first = Math.floor(from / bar);

  return Array.from({ length: Math.ceil(to / bar) - first }, (_, i) => {
    const start = (first + i) * bar;

    return [first + i, Math.min(to, start + bar) - Math.max(from, start)];
  });
}

const cases = BLOCKS_MS.flatMap((blockMs) =>
  METERS.flatMap((meter) =>
    Array.from({ length: ROUNDS }, (_, i) => ({
      blockMs,
      meter,
      name: meter.join("/"),
      seed: i + 1,
    })),
  ),
);

// These run every sample of the audio, which is slow with coverage on.
describe("listener timing", { timeout: 20_000 }, () => {
  it.each(cases)(
    "files each bar with its own audio, all of it: $name, $blockMs ms blocks, seed $seed",
    ({ blockMs, meter, seed }) => {
      const { listener, plays, bar, beatMs } = threePlays(seed, blockMs, meter);
      const last = plays.at(-1) as Play;

      listener.runTo(last.endMs + 1000);

      for (const filed of listener.filed()) {
        expect(wrongLevel(filed, levelOf(filed.bar))).toBeNull();
      }

      // Each bar of the last play heard long enough holds all of it.
      const end = last.fromBeats + (last.endMs - last.startMs) / beatMs;

      const barSeconds = (bar * beatMs) / 1000;

      for (const [b, heard] of beatsPerBar(last.fromBeats, end, bar)) {
        const seconds = (heard * beatMs) / 1000;

        if (seconds <= Math.max(0.2, barSeconds / 8)) {
          continue;
        }

        // A scrap past the last line doesn't count.
        const got = barOf(listener, b + 1)?.seconds as number;

        expect(got).toBeGreaterThan(seconds - 0.033);
        // A vector at the start, one at the stop, and the 64 samples it takes to
        // tell a stop.
        expect(got).toBeLessThan(seconds + 0.0045);
      }
    },
  );

  it.each(cases.filter(({ seed }) => seed <= ROUNDS / 2))(
    "is done only once the last bar is filed, however busy Max is: $name, $blockMs ms blocks, seed $seed",
    ({ blockMs, meter, seed }) => {
      const { listener, plays } = threePlays(seed, blockMs, meter);
      const { endMs } = plays.at(-1) as Play;

      // Max stops answering soon after the stop, for up to 400 ms.
      listener.busy(endMs + 10 * seed, endMs + 140 * seed);

      let now = endMs;

      do {
        now += 20;
        listener.runTo(now);
      } while (isBusy(listener) && now < endMs + 2000);

      const then = listener.filed();

      listener.runTo(now + 2000);
      expect(listener.filed()).toStrictEqual(then);
      expect(now - endMs).toBeLessThan(1000);
    },
  );

  it("files the same bars when Max is stuck while they play", () => {
    const bars = [false, true].map((stuck) => {
      const listener = clockedListener(SONG);

      listener.play({ startMs: 1000, endMs: 13_000, fromBeats: 0 });

      if (stuck) {
        listener.busy(1010, 9500);
      }

      listener.runTo(14_000);

      return listener
        .filed()
        .map(({ bar, seconds, peak, run }) => ({ bar, seconds, peak, run }));
    });

    expect(bars[0]).toHaveLength(6);
    expect(bars[1]).toStrictEqual(bars[0]);
  });

  it("says when a bar was heard, not when a stuck Max got to it", () => {
    const listener = clockedListener(SONG);

    listener.play({ startMs: 1000, endMs: 9000, fromBeats: 0 });
    listener.busy(2500, 6000);
    listener.runTo(10_000);

    // Bar 1 ended at 3 s.
    expect(barOf(listener, 1)?.heardAt).toBeGreaterThan(2990);
    expect(barOf(listener, 1)?.heardAt).toBeLessThan(3060);
  });

  it("drops what it missed while Max was stuck too long, and says nothing wrong", () => {
    const listener = clockedListener(SONG);

    // 100 beats behind, with room for 64.
    listener.play({ startMs: 1000, endMs: 61_000, fromBeats: 0 });
    listener.busy(1010, 51_000);
    listener.runTo(62_000);

    const filed = listener.filed();

    // The last 63 beats it had room for.
    expect(filed.length).toBeGreaterThan(14);

    for (const bar of filed) {
      expect(wrongLevel(bar, levelOf(bar.bar))).toBeNull();
    }
  });

  it("takes no beat on the start of a vector for a jump at a very fast tempo", () => {
    // 86 vectors per beat, and the ramp holds 0 for one of them.
    const tempo = (44_100 * 60) / (86 * 64);
    const listener = clockedListener({ ...SONG, tempo });

    listener.play({ startMs: 0, endMs: (16 * 60_000) / tempo, fromBeats: 0 });
    listener.runTo(4000);

    for (const bar of [0, 1, 2, 3]) {
      expect(wrongLevel(barOf(listener, bar + 1), levelOf(bar))).toBeNull();
      expect(barOf(listener, bar + 1)?.seconds).toBeCloseTo(240 / tempo, 2);
    }
  });

  describe("with the filters running", () => {
    // What a read says of one bar.
    function heard(level: (beats: number) => number, bar: number): Heard {
      const listener = clockedListener({
        ...SONG,
        tempo: 240,
        level,
        filters: true,
      });

      listener.play({ startMs: 100, endMs: 2100, fromBeats: 0 });
      listener.runTo(2400);

      return listener.ask({
        deviceId: DEVICE_ID,
        op: "listener_read",
        from: bar,
        to: bar,
      }) as unknown as Heard;
    }

    const tone =
      (hz: number, amplitude: number) =>
      (beats: number): number =>
        amplitude * Math.sin(2 * Math.PI * hz * (beats / 4));

    it("adds nothing at the beats to a held low note", () => {
      const { absBands, width, tilt } = heard(tone(110, 0.25), 2);

      expect(absBands.air).toBeLessThan(-100);
      expect(width.hi).toBe("silent");
      expect(tilt).toBeLessThan(-10);
    });

    it("reads a silent bar after a loud low note as silent", () => {
      const { absBands, lufs, peak } = heard(
        (beats) => (beats < 4 ? tone(60, 0.8)(beats) : 0),
        2,
      );

      expect(peak).toBe(-200);
      expect(lufs).toBe(-200);
      expect(Math.max(...Object.values(absBands))).toBe(-200);
    });
  });

  it("keeps a full beat of a fast x/16 meter when a play ends on it", () => {
    const listener = clockedListener({
      ...SONG,
      numerator: 7,
      denominator: 16,
      tempo: 170,
      level: levelBy(1.75),
    });

    // Six sixteenths, but for the last half a millisecond.
    listener.play({ startMs: 1000, endMs: 1529, fromBeats: 0 });
    listener.runTo(2500);

    expect(barOf(listener, 1)?.seconds).toBeGreaterThan(0.52);
  });

  it("counts by the new meter when it changes as a play starts right after a stop", () => {
    const listener = clockedListener({ ...SONG, numerator: 3 });

    listener.play({ startMs: 1000, endMs: 4000, fromBeats: 0 });
    listener.play({ startMs: 4010, endMs: 10_010, fromBeats: 16 });
    // 2 ms after the start is reported, before the script looks for the stop.
    listener.meter(4037, 4, 4);
    listener.runTo(11_000);

    // In 4/4, beats 16 to 28 are bars 5 to 7.
    expect(
      listener
        .filed()
        .filter(({ run }) => run > 1)
        .map(({ bar }) => bar),
    ).toStrictEqual([4, 5, 6]);
  });

  it("hears a play in another meter that Max was stuck at the start of", () => {
    const listener = clockedListener(SONG);

    listener.play({ startMs: 1000, endMs: 3000, fromBeats: 0 });
    listener.runTo(4000);
    // Bars 5 to 9 of 3/4, the start reported a beat late.
    listener.play({ startMs: 5000, endMs: 12_500, fromBeats: 12 });
    listener.busy(4990, 5600);
    listener.meter(5010, 3, 4);
    listener.runTo(14_000);

    const later = listener.filed().filter(({ run }) => run > 1);

    expect(later.map(({ bar }) => bar)).toStrictEqual([4, 5, 6, 7, 8]);
  });

  it("files none of a play by the meter of the next", () => {
    const listener = clockedListener({
      ...SONG,
      numerator: 3,
      latency: 9600,
      level: levelBy(3),
    });

    // Bars 5 and 6 of 3/4. The last beat is still on its way when 4/4 starts,
    // where it would be in bar 5.
    listener.play({ startMs: 1000, endMs: 4000, fromBeats: 12 });
    listener.play({ startMs: 4100, endMs: 5000, fromBeats: 40 });
    listener.meter(4130, 4, 4);
    listener.runTo(6000);

    expect(wrongLevel(barOf(listener, 5), levelOf(4))).toBeNull();
    expect(barOf(listener, 5)?.seconds).toBeCloseTo(1.5, 2);
  });

  it("dates a bar right after gen~'s sample count wraps", () => {
    const listener = clockedListener(SONG);

    // The count wraps at 23.8 s, before the stop is reported.
    listener.play({ startMs: 21_770, endMs: 23_770, fromBeats: 0 });
    listener.runTo(24_500);

    expect(barOf(listener, 1)?.heardAt).toBeGreaterThan(23_700);
    expect(barOf(listener, 1)?.heardAt).toBeLessThan(23_830);
  });

  it("loses no bar when the meter changes on a bar line", () => {
    // Two bars of 4/4, then 3/4: bar 3 in 3/4 is beats 6 to 9.
    const listener = clockedListener(SONG);

    listener.play({ startMs: 1000, endMs: 14_000, fromBeats: 0 });
    listener.meter(5040, 3, 4);
    listener.runTo(5500);

    expect(wrongLevel(barOf(listener, 1), levelOf(0))).toBeNull();
    expect(wrongLevel(barOf(listener, 2), levelOf(1))).toBeNull();
    expect(barOf(listener, 2)?.seconds).toBeCloseTo(2, 2);
  });

  it("files a one-beat play that starts under another meter", () => {
    const listener = clockedListener(SONG);

    // Live says so a moment after the start: bar 5 of 3/4 is beats 12 to 15.
    listener.play({ startMs: 1000, endMs: 1500, fromBeats: 12 });
    listener.meter(1050, 3, 4);
    listener.runTo(2500);

    expect(listener.filed().map(({ bar }) => bar)).toStrictEqual([4]);
  });

  it.each([300, 700])(
    "files it right when Max was held up for %i ms at the start, too",
    (ms) => {
      const listener = clockedListener(SONG);

      // Held-up reports come in the order they were set here.
      listener.meter(1050, 3, 4);
      listener.play({ startMs: 1000, endMs: 2500, fromBeats: 12 });
      listener.runTo(1026);
      // Looking the latency up in a large Set takes this long.
      listener.busy(1027, 1027 + ms);
      listener.runTo(3500);

      expect(listener.filed().map(({ bar }) => bar)).toStrictEqual([4]);
      expect(barOf(listener, 5)?.seconds).toBeCloseTo(1.5, 2);
    },
  );

  it.each([
    [3, 8, 180, 3, 700],
    [7, 8, 120, 3, 300],
    [5, 8, 120, 2, 300],
    [7, 16, 120, 1, 700],
  ])(
    "puts no bar's audio in another when Max is held up starting in %i/%i",
    (numerator, denominator, tempo, fromBeats, ms) => {
      const bar = (numerator * 4) / denominator;
      const listener = clockedListener({
        ...SONG,
        tempo,
        level: levelBy(bar),
      });

      // Until then gen~ cuts by whole quarter notes, and some cross a bar line.
      listener.meter(1050, numerator, denominator);
      listener.play({ startMs: 1000, endMs: 6000, fromBeats });
      listener.runTo(1026);
      listener.busy(1027, 1027 + ms);
      listener.runTo(7000);

      expect(listener.filed().length).toBeGreaterThan(2);

      for (const filed of listener.filed()) {
        expect(wrongLevel(filed, levelOf(filed.bar))).toBeNull();
      }
    },
  );

  it("cuts between beats once the meter changes to 7/8 while playing", () => {
    const listener = clockedListener({ ...SONG, level: levelBy(3.5) });

    listener.play({ startMs: 1000, endMs: 11_500, fromBeats: 0 });
    listener.meter(5100, 7, 8);
    listener.runTo(12_500);

    // From beat 10.5, bar 4 of 7/8.
    for (const bar of [3, 4, 5]) {
      expect(wrongLevel(barOf(listener, bar + 1), levelOf(bar))).toBeNull();
    }
  });

  it("files the last bar by the meter it was heard in when the stop changes it", () => {
    const listener = clockedListener({ ...SONG, numerator: 3 });

    // Bar 5 of 3/4; the stop puts the playhead back under 4/4.
    listener.play({ startMs: 1000, endMs: 2500, fromBeats: 12 });
    listener.meter(2530, 4, 4);
    listener.runTo(3500);
    expect(listener.filed().map(({ bar }) => bar)).toStrictEqual([4]);

    // And the next play counts in 4/4.
    listener.play({ startMs: 4000, endMs: 6000, fromBeats: 4 });
    listener.runTo(7000);
    expect(listener.filed().map(({ bar }) => bar)).toStrictEqual([4, 1]);
  });

  it("keeps a bar whole when the tempo changes in it", () => {
    const listener = clockedListener(SONG);

    // Bars 1-3; the tempo doubles half way through bar 2.
    listener.play({ startMs: 1000, endMs: 4000, fromBeats: 0 });
    listener.play({
      startMs: 4000,
      endMs: 5500,
      fromBeats: 6,
      tempo: 240,
      carriesOn: true,
    });
    listener.runTo(6500);

    expect(barOf(listener, 2)?.seconds).toBeCloseTo(1.5, 1);
    expect(wrongLevel(barOf(listener, 2), levelOf(1))).toBeNull();
    expect(wrongLevel(barOf(listener, 3), levelOf(2))).toBeNull();
  });

  it("doesn't count what a late stop played of the next beat", () => {
    const listener = clockedListener({ ...SONG, level: levelBy(1) });

    // Beat 2 of bar 1, quiet, then 30 ms of beat 3, loud.
    listener.play({ startMs: 1000, endMs: 1530, fromBeats: 1 });
    listener.runTo(2500);

    expect(wrongLevel(barOf(listener, 1), levelOf(1))).toBeNull();
  });

  it.each([20, 70, 150])(
    "keeps two plays apart when the second starts %d ms after the first",
    (gap) => {
      const listener = clockedListener(SONG);

      listener.play({ startMs: 1000, endMs: 3000, fromBeats: 0 });
      listener.play({ startMs: 3000 + gap, endMs: 5000 + gap, fromBeats: 8 });
      listener.runTo(6000);

      const [first, second] = [barOf(listener, 1), barOf(listener, 3)];

      expect(wrongLevel(first, levelOf(0))).toBeNull();
      expect(wrongLevel(second, levelOf(2))).toBeNull();
      expect(second?.run).toBe((first?.run as number) + 1);
    },
  );

  it("files no bar under the wrong meter when it changes while playing", () => {
    // 4/4, then 3/4 from the middle of bar 3, whose beats are other bars' now.
    const listener = clockedListener({ ...SONG, level: levelBy(3) });

    listener.play({ startMs: 1000, endMs: 14_000, fromBeats: 0 });
    listener.meter(6300, 3, 4);
    listener.runTo(6299);

    const before = new Set(listener.filed().map((bar) => JSON.stringify(bar)));

    listener.runTo(15_000);

    const after = listener
      .filed()
      .filter((bar) => !before.has(JSON.stringify(bar)));

    expect(after.length).toBeGreaterThan(3);

    for (const bar of after) {
      expect(wrongLevel(bar, levelOf(bar.bar))).toBeNull();
    }
  });

  it.each(BLOCKS_MS)(
    "repeats no bar while the device is off, with %d ms blocks",
    (blockMs) => {
      const listener = clockedListener({ ...SONG, blockMs, lagMs: 30 });

      // Eight bars of 2 s; off in bar 3, back on in bar 6.
      listener.play({ startMs: 1000, endMs: 17_000, fromBeats: 0 });
      listener.deviceOn(6000, false);
      listener.deviceOn(12_000, true);
      listener.runTo(19_000);

      const filed = listener.filed();
      const whole = filed.filter(({ seconds }) => seconds > 1.9);

      expect(whole.map(({ bar }) => bar + 1)).toStrictEqual([1, 2, 7, 8]);
      expect(filed.map(({ bar }) => bar + 1)).not.toContain(4);
      expect(filed.map(({ bar }) => bar + 1)).not.toContain(5);

      for (const bar of filed) {
        expect(wrongLevel(bar, levelOf(bar.bar))).toBeNull();
      }
    },
  );

  it("gives up on a stop it can't hear while the device is off", () => {
    const listener = clockedListener(SONG);

    listener.play({ startMs: 1000, endMs: 6000, fromBeats: 0 });
    listener.deviceOn(4000, false);
    listener.runTo(6300);
    expect(isBusy(listener)).toBe(false);
    expect(listener.filed().map(({ bar }) => bar)).toStrictEqual([0]);

    // Back on for another play: nothing of the old one is filed with it.
    listener.deviceOn(7000, true);
    listener.play({ startMs: 8000, endMs: 12_000, fromBeats: 16 });
    listener.runTo(13_000);

    expect(listener.filed().map(({ bar }) => bar)).toStrictEqual([0, 4, 5]);
    expect(wrongLevel(barOf(listener, 5), levelOf(4))).toBeNull();
  });
});
