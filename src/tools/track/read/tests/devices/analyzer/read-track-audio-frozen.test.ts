// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Live plays a frozen track's freeze audio in place of its devices, so its
// analyzer reads silence while the track sounds.

import { describe, expect, it } from "vitest";
import { readOneTrack } from "../../../read-track.ts";
import {
  analyzerOf,
  MAIN,
  setupAnalyzerTracks,
  T0,
  T1,
} from "./analyzer-fixtures.ts";

const NOT_MEASURED =
  "rozen track can't be measured, since Live plays its freeze audio in place of the devices; ask the user to unfreeze it.";

const main = { path: MAIN, id: "main", analyzer: analyzerOf() };
const heard = { path: T0, id: "a", name: "A", analyzer: analyzerOf() };
const frozen = {
  path: T1,
  id: "b",
  name: "B",
  frozen: true,
  analyzer: analyzerOf({ lufs: -100 }),
};

const audioOf = (args: object): string =>
  String(readOneTrack({ include: ["audio-analysis"], ...args }).audioAnalysis);

describe("readOneTrack include audio-analysis with a frozen track", () => {
  it.each([
    ["an analyzer", frozen],
    ["no analyzer", { ...frozen, analyzer: undefined }],
  ])("says so in place of a reading, with %s on it", (_, track) => {
    setupAnalyzerTracks([track]);

    expect(audioOf({ path: "t1" })).toBe(`A f${NOT_MEASURED}`);
  });

  it("says so for a frozen reference", () => {
    setupAnalyzerTracks([main, frozen]);

    const audio = audioOf({ path: "mt", analysisReference: "t1" });

    expect(audio).toContain(`Reference t1: a f${NOT_MEASURED}`);
    expect(audio).not.toContain("vs reference");
  });

  it("says a mix's shares leave it out because it is frozen", () => {
    setupAnalyzerTracks([main, heard, frozen]);

    const audio = audioOf({ path: "mt" });

    expect(audio).toContain("sub A 100%");
    expect(audio).toContain(
      "Not counted (frozen, so it can't be measured): B.",
    );
  });
});
