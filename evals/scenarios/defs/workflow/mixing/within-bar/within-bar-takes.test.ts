// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { RATE } from "../helpers/wav-file.ts";
import {
  BAR_SECONDS,
  BEAT_SECONDS,
  fallingAt,
  hitsAt,
  LOUD_BAR,
  LOUD_BEAT,
  LOUD_DB,
  risingAt,
  SECONDS,
  SHAPE_DB,
} from "./within-bar-takes.ts";

const dB = (level: number): number => 20 * Math.log10(level);

// Peak and RMS, in dB, of each stretch of a sound.
function measure(
  sampleAt: (t: number) => number,
  stretchSeconds: number,
): { peak: number; rms: number }[] {
  const size = Math.round(stretchSeconds * RATE);

  return Array.from({ length: SECONDS / stretchSeconds }, (_, stretch) => {
    let peak = 0;
    let power = 0;

    for (let i = stretch * size; i < (stretch + 1) * size; i++) {
      const sample = sampleAt(i / RATE);

      peak = Math.max(peak, Math.abs(sample));
      power += sample ** 2 / size;
    }

    return { peak: dB(peak), rms: dB(Math.sqrt(power)) };
  });
}

describe("loud hit sample", () => {
  const beats = measure(hitsAt, BEAT_SECONDS).map((beat) => beat.peak);
  const loudIndex = (LOUD_BAR - 1) * 4 + LOUD_BEAT - 1;

  it("has one hit louder than the rest, by the stated amount", () => {
    const others = beats.filter((_, index) => index !== loudIndex);

    expect(Math.max(...others) - Math.min(...others)).toBeLessThan(0.1);
    expect((beats[loudIndex] as number) - (others[0] as number)).toBeCloseTo(
      LOUD_DB,
      1,
    );
  });

  it("shows which bar by its whole-bar peak", () => {
    const bars = measure(hitsAt, BAR_SECONDS).map((bar) => bar.peak);

    expect(bars.indexOf(Math.max(...bars))).toBe(LOUD_BAR - 1);
  });
});

describe("level shape samples", () => {
  it("read alike over every whole bar", () => {
    const rising = measure(risingAt, BAR_SECONDS);
    const falling = measure(fallingAt, BAR_SECONDS);

    for (const [index, bar] of rising.entries()) {
      expect(bar.peak).toBeCloseTo(falling[index]?.peak as number, 1);
      expect(bar.rms).toBeCloseTo(falling[index]?.rms as number, 1);
      expect(bar.rms).toBeCloseTo(rising[0]?.rms as number, 1);
    }
  });

  it("differ between the halves of a bar", () => {
    const [risingFirst, risingSecond] = measure(risingAt, BAR_SECONDS / 2);
    const [fallingFirst, fallingSecond] = measure(fallingAt, BAR_SECONDS / 2);
    const half = SHAPE_DB / 2;

    expect((risingSecond?.rms ?? 0) - (risingFirst?.rms ?? 0)).toBeCloseTo(
      half,
      0,
    );
    expect((fallingFirst?.rms ?? 0) - (fallingSecond?.rms ?? 0)).toBeCloseTo(
      half,
      0,
    );
  });
});
