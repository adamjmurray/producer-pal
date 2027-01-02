// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { readOneTrack } from "../../../read-track.ts";
import { ANALYZER_BANDS } from "../../../helpers/audio/analyzer-reading.ts";
import {
  analyzerOf,
  setupAnalyzerTracks,
  MAIN,
  T0,
  T1,
  T2,
  T3,
} from "./analyzer-fixtures.ts";

type Tracks = Parameters<typeof setupAnalyzerTracks>[0];

// The shares line of a read.
function sharesOf(path: string, tracks: Tracks): string | undefined {
  setupAnalyzerTracks(tracks);

  return String(
    readOneTrack({ path, include: ["audio-analysis"] }).audioAnalysis,
  )
    .split("\n")
    .find((line) => line.startsWith("Tracks behind"));
}

// The line with the same shares in every band.
function sharesLine(text: string, unmeasured = ""): string {
  const bands = ANALYZER_BANDS.map((band) => `${band} ${text}`);

  return `Tracks behind each band (after fader and pan): ${bands.join(" | ")}.${unmeasured}`;
}

/**
 * A track in a group, with an analyzer.
 * @param path - Its Live path
 * @param name - Its name; the id is the same in lower case
 * @param groupId - The group's id
 * @returns The track
 */
function member(path: string, name: string, groupId: string): Tracks[number] {
  return {
    path,
    id: name.toLowerCase(),
    name,
    groupId,
    analyzer: analyzerOf(),
  };
}

const main = { path: MAIN, id: "main", analyzer: analyzerOf() };

describe("readOneTrack include audio-analysis, the tracks a mix hears", () => {
  it.each([
    ["silenced by another track's solo", { soloedOut: true }],
    ["muted", { mute: true }],
  ])("leaves out a track %s from the main track's shares", (_, state) => {
    expect(
      sharesOf("mt", [
        main,
        { path: T0, id: "a", name: "A", analyzer: analyzerOf() },
        { path: T1, id: "b", name: "B", analyzer: analyzerOf(), ...state },
      ]),
    ).toBe(sharesLine("A 100%"));
  });

  it("keeps only the soloed track when it sits in a group", () => {
    expect(
      sharesOf("mt", [
        main,
        { path: T0, id: "bus", name: "Bus", group: true },
        member(T1, "In", "bus"),
        { ...member(T2, "Beside", "bus"), soloedOut: true },
        {
          path: T3,
          id: "out",
          name: "Out",
          soloedOut: true,
          analyzer: analyzerOf(),
        },
      ]),
    ).toBe(sharesLine("In 100%"));
  });

  it("leaves out a track when a group between it and the mix is silenced", () => {
    expect(
      sharesOf("t0", [
        { path: T0, id: "bus", group: true, analyzer: analyzerOf() },
        { path: T1, id: "sub", group: true, groupId: "bus", soloedOut: true },
        member(T2, "In", "sub"),
        member(T3, "Kept", "bus"),
      ]),
    ).toBe(sharesLine("Kept 100%"));
  });

  it("leaves out a group's track beside the soloed one", () => {
    expect(
      sharesOf("t0", [
        { path: T0, id: "bus", group: true, analyzer: analyzerOf() },
        member(T1, "In", "bus"),
        { ...member(T2, "Beside", "bus"), soloedOut: true },
      ]),
    ).toBe(sharesLine("In 100%"));
  });

  it("gives a group no shares when a track outside it is soloed", () => {
    expect(
      sharesOf("t0", [
        {
          path: T0,
          id: "bus",
          group: true,
          soloedOut: true,
          analyzer: analyzerOf(),
        },
        {
          path: T1,
          id: "in",
          groupId: "bus",
          soloedOut: true,
          analyzer: analyzerOf(),
        },
        { path: T2, id: "out", analyzer: analyzerOf() },
      ]),
    ).toBeUndefined();
  });

  it("counts a group with no analyzer through its members", () => {
    expect(
      sharesOf("mt", [
        main,
        { path: T0, id: "drums", name: "Drums", group: true },
        member(T1, "Kick", "drums"),
        member(T2, "Snare", "drums"),
      ]),
    ).toBe(sharesLine("Kick 50%, Snare 50%"));
  });

  it("names the member it couldn't count, not the group with no analyzer", () => {
    expect(
      sharesOf("mt", [
        main,
        { path: T0, id: "drums", name: "Drums", group: true },
        member(T1, "Kick", "drums"),
        { path: T2, id: "snare", name: "Snare", groupId: "drums" },
      ]),
    ).toBe(sharesLine("Kick 100%", " Not counted (nothing measured): Snare."));
  });

  it("counts a sub-group with no analyzer through its members in a group's read", () => {
    expect(
      sharesOf("t0", [
        { path: T0, id: "bus", group: true, analyzer: analyzerOf() },
        { path: T1, id: "sub", name: "Sub", group: true, groupId: "bus" },
        member(T2, "Hat", "sub"),
      ]),
    ).toBe(sharesLine("Hat 100%"));
  });
});
