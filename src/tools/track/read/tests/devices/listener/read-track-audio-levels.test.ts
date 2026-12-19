// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { readOneTrack } from "../../../read-track.ts";
import {
  listenerOf,
  reading,
  setupListenerTracks,
} from "./listener-fixtures.ts";

const T0 = String(livePath.track(0));

// Everything in a plain track's line before the first level field, and after.
const HEAD = "bars 1-4 (7.3 s): pk -3 lufs -16 cr 15";
const TAIL =
  "corr 0.8 low 1 | S/M lo -20 mid -10 hi -8 | dBFS sub -30 bass -24 lmid -26 mid -27 pres -30 bril -33 air -36 | tilt -3 | flags none";

function lineWith(overrides: Record<string, unknown>): string {
  setupListenerTracks([
    { path: T0, id: "t0", listener: listenerOf(overrides) },
  ]);

  return String(
    readOneTrack({ trackIndex: 0, include: ["audio"] }).audio,
  ).split("\n")[0]!;
}

describe("readOneTrack include audio, level spread", () => {
  it("shows the loudness spread in whole LUFS and the time above each level", () => {
    expect(
      lineWith({
        lufsSpread: [-24.4, -17.6, -13.1],
        above: [0.2, 4.04, 12.3, 30, 55.5, 80, 95, 99.97],
      }),
    ).toBe(
      `${HEAD} | spread -24/-18/-13 | above -3dB 0.2% -6dB 4% -9dB 12% -12dB 30% -15dB 56% -18dB 80% -21dB 95% -24dB 100% | ${TAIL}`,
    );
  });

  it("names only the levels some samples are above", () => {
    expect(
      lineWith({
        lufsSpread: [-30, -20, -15],
        above: [0, 0.004, 0.034, 1.26, 9.8, 20, 41, 63],
      }),
    ).toBe(
      `${HEAD} | spread -30/-20/-15 | above -9dB 0.034% -12dB 1.3% -15dB 9.8% -18dB 20% -21dB 41% -24dB 63% | ${TAIL}`,
    );
  });

  it("says none when nothing is above the lowest level", () => {
    expect(
      lineWith({
        lufsSpread: [-30, -20, -15],
        above: [0, 0, 0, 0, 0, 0, 0, 0.002],
      }),
    ).toBe(`${HEAD} | spread -30/-20/-15 | above none | ${TAIL}`);
    expect(lineWith({ above: [0, 0, 0, 0, 0, 0, 0, 0] })).toBe(
      `${HEAD} | above none | ${TAIL}`,
    );
  });

  it("reads a listener built before them as it always did", () => {
    expect(lineWith({})).toBe(`${HEAD} | ${TAIL}`);
  });

  it("leaves out figures of the wrong shape instead of reporting garbage", () => {
    expect(
      lineWith({
        lufsSpread: [-30, "loud", null] as never,
        above: [1, 2, 3] as never,
      }),
    ).toBe(`${HEAD} | ${TAIL}`);
    expect(
      lineWith({
        lufsSpread: [-30, -20] as never,
        above: ["a", 1, 1, 1, 1, 1, 1, 1] as never,
      }),
    ).toBe(`${HEAD} | ${TAIL}`);
    expect(
      lineWith({
        lufsSpread: [-30, Number.NaN, -10],
        above: Array.from({ length: 8 }, () => Number.NaN),
      }),
    ).toBe(`${HEAD} | ${TAIL}`);
  });

  it("shows the spread without the time above, and the reverse", () => {
    expect(lineWith({ lufsSpread: [-30, -20, -15] })).toBe(
      `${HEAD} | spread -30/-20/-15 | ${TAIL}`,
    );
    expect(lineWith({ above: [5, 5, 5, 5, 5, 5, 5, 5] })).toContain(
      `${HEAD} | above -3dB 5% -6dB 5%`,
    );
  });

  it("prints the second range's own spread and time above with audioCompare", () => {
    setupListenerTracks([
      {
        path: T0,
        id: "t0",
        listener: (request) =>
          reading([Number(request.from), Number(request.to)], {
            lufsSpread: request.from === 1 ? [-30, -20, -15] : [-22, -16, -12],
            above:
              request.from === 1
                ? [0, 0, 0, 0, 0, 0, 0, 0]
                : [1, 2, 3, 4, 5, 6, 7, 8],
          }),
      },
    ]);

    const lines = String(
      readOneTrack({
        trackIndex: 0,
        include: ["audio"],
        audioRange: "1-4",
        audioCompare: "5-8",
      }).audio,
    ).split("\n");

    expect(lines[0]).toContain("| spread -30/-20/-15 | above none |");
    expect(lines[1]).toContain(
      "| spread -22/-16/-12 | above -3dB 1% -6dB 2% -9dB 3% -12dB 4% -15dB 5% -18dB 6% -21dB 7% -24dB 8% |",
    );
  });
});
