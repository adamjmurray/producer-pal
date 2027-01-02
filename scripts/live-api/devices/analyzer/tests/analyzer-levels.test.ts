// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  loadAnalyzer,
  oneSecond,
  read,
  withSlices,
} from "./helpers/analyzer-rig-test-helpers.ts";

const repeat = (power: number, times: number): number[] =>
  Array.from({ length: times }, () => power);

describe("analyzer.js loudness spread", () => {
  it("reads the 10th, 50th and 95th percentile of the 400 ms windows", () => {
    const rig = loadAnalyzer();

    rig.playing(true);
    // Five windows, from all quiet to all loud: -20.7, -15.6, -13.3, -11.8 and
    // -10.7 LUFS. The median is the middle window, the others interpolate.
    rig.setSums(
      withSlices(oneSecond(0.01, 0.5), [...repeat(0.01, 4), ...repeat(0.1, 4)]),
    );
    rig.at(4);

    expect(read(rig).lufsSpread).toStrictEqual([-18.6, -13.3, -10.9]);
  });

  it("leaves windows under the absolute gate out, so silence doesn't set the quiet end", () => {
    const rig = loadAnalyzer();

    rig.playing(true);
    rig.setSums(
      withSlices(oneSecond(0.01, 0.5), [
        ...repeat(0.01, 10),
        ...repeat(1e-12, 10),
      ]),
    );
    rig.at(4);

    // The silent windows (-120 LUFS) would give -120 at the 10th percentile.
    expect(read(rig).lufsSpread).toStrictEqual([-24, -20.7, -20.7]);
  });

  it("gives no spread from fewer than two windows over the gate", () => {
    const rig = loadAnalyzer();

    rig.playing(true);
    // One window, and then silence only.
    rig.setSums(withSlices(oneSecond(0.01, 0.5), [0.02, 0.02]));
    rig.at(4);
    rig.setSums(oneSecond(1e-9, 1e-4));
    rig.at(8);

    expect(read(rig, { from: 1, to: 1 })).not.toHaveProperty("lufsSpread");
    expect(read(rig, { from: 2, to: 2 })).not.toHaveProperty("lufsSpread");
  });

  it("forms windows across the bars of a range", () => {
    const rig = loadAnalyzer();

    rig.playing(true);
    rig.setSums(withSlices(oneSecond(0.01, 0.5), repeat(0.01, 4)));
    rig.at(4);
    rig.setSums(withSlices(oneSecond(0.1, 0.5), repeat(0.1, 4)));
    rig.at(8);

    // One window per bar and the four that straddle them.
    expect(read(rig, { from: 1, to: 2 }).lufsSpread).toStrictEqual([
      -18.6, -13.3, -10.9,
    ]);
  });
});

describe("analyzer.js spike", () => {
  // Bars of one second, each given as [K-weighted power, peak] per slice.
  function spikeOf(...bars: Array<Array<[number, number]>>): unknown {
    const rig = loadAnalyzer();

    rig.playing(true);

    for (const [i, slices] of bars.entries()) {
      rig.setSums(
        withSlices(
          oneSecond(0.01, 0.5),
          slices.map(([power]) => power),
          slices.map(([, peak]) => peak),
        ),
      );
      rig.at(4 * (i + 1));
    }

    return read(rig, { from: 1, to: bars.length }).spike;
  }

  it("reads the peak over the mean level of the two channels, not their sum", () => {
    // Full scale at -20 dB per channel.
    expect(spikeOf([[0.02, 1]])).toBe(20);
  });

  it("takes the median crest of the slices with the highest peaks", () => {
    expect(
      spikeOf([
        [0.02, 1],
        [0.2, 1],
        [0.002, 1],
        // Over 3 dB down: the highest crest of all, but not a top peak.
        [2e-6, 0.7],
        [2e-6, 0.7],
        [2e-6, 0.7],
      ]),
    ).toBe(20);
  });

  it("counts a slice within 3 dB of the highest peak, averaging the middle two", () => {
    // Crests of 20 and, 2.9 dB under the top peak, 7.1.
    expect(
      spikeOf([
        [0.02, 1],
        [0.2, 0.7161],
      ]),
    ).toBe(13.5);
  });

  it("finds the highest peaks over all the bars read, not bar by bar", () => {
    const quiet: Array<[number, number]> = [
      [0.0002, 0.5],
      [0.0002, 0.5],
    ];

    expect(spikeOf([[0.2, 1]], quiet)).toBe(10);
    expect(spikeOf(quiet)).toBe(34);
  });

  it("gives none with no slices, or with nothing but silence", () => {
    expect(spikeOf([])).toBeUndefined();
    expect(
      spikeOf([
        [0, 0],
        [0, 0],
      ]),
    ).toBeUndefined();
  });
});

describe("analyzer.js time above each level", () => {
  it("gives the percent of samples above -3, -6, ... -24 dBFS", () => {
    const rig = loadAnalyzer();

    rig.playing(true);
    rig.setSums(
      oneSecond(0.01, 0.5, [48, 480, 2400, 4800, 9600, 24000, 38400, 48000]),
    );
    rig.at(4);

    expect(read(rig).above).toStrictEqual([0.1, 1, 5, 10, 20, 50, 80, 100]);
  });

  it("adds the counts of every bar read before dividing", () => {
    const rig = loadAnalyzer();

    rig.playing(true);
    rig.setSums(oneSecond(0.01, 0.5, [480, 480, 480, 480, 480, 480, 480, 480]));
    rig.at(4);
    rig.setSums(oneSecond(0.01, 0.5, [0, 0, 0, 0, 0, 0, 0, 0]));
    rig.at(8);

    expect(read(rig, { from: 1, to: 2 }).above).toStrictEqual(
      Array.from({ length: 8 }, () => 0.5),
    );
    expect(read(rig, { from: 2, to: 2 }).above).toStrictEqual(
      Array.from({ length: 8 }, () => 0),
    );
  });
});
