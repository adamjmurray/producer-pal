// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { SECONDS, spikyAt, sustainedAt } from "./peak-shape-samples.ts";
import { RATE } from "./wav-file.ts";

const SLICE = RATE / 10;

const dB = (level: number): number => 20 * Math.log10(level);

// The listener's `spike`, with a plain RMS in place of its K-weighted one:
// under 1 dB apart for these two sounds.
function measure(sampleAt: (t: number) => number): {
  peak: number;
  spike: number;
} {
  const slices = Array.from({ length: SECONDS * 10 }, (_, slice) => {
    let peak = 0;
    let power = 0;

    for (let i = slice * SLICE; i < (slice + 1) * SLICE; i++) {
      const sample = sampleAt(i / RATE);

      peak = Math.max(peak, Math.abs(sample));
      power += sample ** 2 / SLICE;
    }

    return { peak: dB(peak), crest: dB(peak) - dB(Math.sqrt(power)) };
  });
  const peak = Math.max(...slices.map((slice) => slice.peak));
  const crests = slices
    .filter((slice) => slice.peak >= peak - 3)
    .map((slice) => slice.crest)
    .toSorted((a, b) => a - b);

  return { peak, spike: crests[Math.floor(crests.length / 2)] as number };
}

describe("peak shape samples", () => {
  it("peak at the same level", () => {
    expect(measure(spikyAt).peak).toBeCloseTo(-2, 0);
    expect(measure(sustainedAt).peak).toBeCloseTo(-2, 0);
  });

  // The Skill's limits are about 16 and 13.
  it("sit far from the limits between brief and sustained peaks", () => {
    expect(measure(spikyAt).spike).toBeGreaterThan(20);
    expect(measure(sustainedAt).spike).toBeLessThan(8);
  });
});
