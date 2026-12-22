// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  loadListener,
  oneSecond,
  read,
  withSlices,
} from "./listener-rig-test-helpers.ts";

const repeat = (power: number, times: number): number[] =>
  Array.from({ length: times }, () => power);

describe("listener.js loudness spread", () => {
  it("reads the 10th, 50th and 95th percentile of the 400 ms windows", () => {
    const rig = loadListener();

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
    const rig = loadListener();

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
    const rig = loadListener();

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
    const rig = loadListener();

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

describe("listener.js time above each level", () => {
  it("gives the percent of samples above -3, -6, ... -24 dBFS", () => {
    const rig = loadListener();

    rig.playing(true);
    rig.setSums(
      oneSecond(0.01, 0.5, [48, 480, 2400, 4800, 9600, 24000, 38400, 48000]),
    );
    rig.at(4);

    expect(read(rig).above).toStrictEqual([0.1, 1, 5, 10, 20, 50, 80, 100]);
  });

  it("adds the counts of every bar read before dividing", () => {
    const rig = loadListener();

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
