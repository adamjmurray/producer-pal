// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { readOneTrack } from "../../../read-track.ts";
import {
  analyzerOf,
  setupAnalyzerTracks,
  T0,
  T1,
  T2,
} from "./analyzer-fixtures.ts";

const AFTER =
  ". The analyzer comes before the track's mute, so it still reads the track in full: these numbers aren't what the mix gets.";

function firstLine(args: Record<string, unknown>): string {
  return String(
    readOneTrack({ include: ["audio-analysis"], ...args }).audioAnalysis,
  ).split("\n")[0] as string;
}

describe("readOneTrack include audio-analysis on a track the mix doesn't hear", () => {
  it("says a muted track isn't in the mix", () => {
    setupAnalyzerTracks([
      { path: T0, id: "t0", mute: true, analyzer: analyzerOf() },
    ]);

    expect(firstLine({ trackIndex: 0 })).toBe(
      `Not in the mix right now: this track is muted${AFTER}`,
    );
  });

  it("names the muted group a track sits in, however deep", () => {
    setupAnalyzerTracks([
      { path: T0, id: "outer", name: "Drums", mute: true },
      { path: T1, id: "inner", name: "Kit", groupId: "outer" },
      { path: T2, id: "t2", groupId: "inner", analyzer: analyzerOf() },
    ]);

    expect(firstLine({ trackIndex: 2 })).toBe(
      `Not in the mix right now: its group "Drums" is muted${AFTER}`,
    );
  });

  it.each([
    ["the track", { soloedOut: true }, {}],
    ["its group", {}, { soloedOut: true }],
  ])("says when another track is soloed, on %s", (_, own, group) => {
    setupAnalyzerTracks([
      { path: T0, id: "bus", ...group },
      { path: T1, id: "t1", groupId: "bus", analyzer: analyzerOf(), ...own },
    ]);

    expect(firstLine({ trackIndex: 1 })).toBe(
      `Not in the mix right now: another track is soloed${AFTER}`,
    );
  });

  it("marks a reading with nothing measured yet", () => {
    setupAnalyzerTracks([
      {
        path: T0,
        id: "t0",
        mute: true,
        analyzer: () => ({
          success: true,
          listener: true,
          range: [1, 1],
          measuredBars: "",
          allBars: "",
        }),
      },
    ]);

    expect(firstLine({ trackIndex: 0 })).toMatch(/^Not in the mix right now/);
  });

  it("leaves the main track and a track with no analyzer unmarked", () => {
    setupAnalyzerTracks([
      {
        path: String(livePath.masterTrack()),
        id: "main",
        mute: true,
        analyzer: analyzerOf(),
      },
      { path: T0, id: "t0", mute: true },
    ]);

    expect(firstLine({ path: "mt" })).toMatch(/^bars 1-4 /);
    expect(firstLine({ trackIndex: 0 })).toMatch(/^No analyzer on this track/);
  });
});
