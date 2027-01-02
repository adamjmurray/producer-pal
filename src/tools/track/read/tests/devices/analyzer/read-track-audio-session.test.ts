// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// An analyzer read of a Session clip slot: the bars measured while that clip
// alone played on the track, its latest run of them.

import { describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { readOneTrack } from "../../../read-track.ts";
import {
  type AnalyzerAnswer,
  reading,
  setupAnalyzerTracks,
  MAIN,
  T0,
} from "./analyzer-fixtures.ts";

// Slot 2 last ran in bars 12-15, slot 3 in bars 17-18.
const RUNS: Record<number, [number, number]> = { 2: [12, 15], 3: [17, 18] };

const sessionAnalyzer: AnalyzerAnswer = (request) => {
  const slots = { slots: [2, 3], allBars: "12-15, 17-18" };

  // Song bars before 12 were never measured.
  if (request.slot == null) {
    const range: [number, number] = [Number(request.from), Number(request.to)];

    return range[1] < 12
      ? { success: true, listener: true, range, measuredBars: "", ...slots }
      : reading(range, slots);
  }

  const slot = Number(request.slot);
  const run = RUNS[slot];

  return run == null
    ? {
        success: true,
        listener: true,
        range: [1, 1],
        measuredBars: "",
        slot,
        ...slots,
      }
    : reading(run, { ...slots, slot });
};

function audioLines(args: Record<string, unknown>): string[] {
  const audio = readOneTrack({
    path: "t0",
    include: ["audio-analysis"],
    ...args,
  }).audioAnalysis;

  return String(audio).split("\n").slice(0, -2);
}

describe("readOneTrack include audio-analysis, Session clips", () => {
  it("reads a clip slot by its latest run of bars", () => {
    const heard = setupAnalyzerTracks([
      { path: T0, id: "t0", analyzer: sessionAnalyzer },
    ]);

    expect(audioLines({ analysisRange: "s2" })[0]).toMatch(
      /^clip s2 \(bars 12-15, 7\.3 s\): pk -3 /,
    );
    expect(heard[0]).toStrictEqual(expect.objectContaining({ slot: 2 }));
  });

  it("compares two clips", () => {
    setupAnalyzerTracks([{ path: T0, id: "t0", analyzer: sessionAnalyzer }]);

    const lines = audioLines({ analysisRange: "S2", analysisCompare: "s3" });

    expect(lines[1]).toMatch(/^clip s3 \(bars 17-18, 7\.3 s\): /);
    expect(lines[2]).toMatch(/^clip s2 → clip s3 \(each change shown/);
  });

  it("names the slots it measured when the clip asked for wasn't", () => {
    setupAnalyzerTracks([{ path: T0, id: "t0", analyzer: sessionAnalyzer }]);

    expect(audioLines({ analysisRange: "s5" })).toStrictEqual([
      "clip s5: nothing measured (clips measured: s2, s3). Play it (ppal-playback play-session-clips with endAfter), then read again.",
    ]);
  });

  it("says the main track has no clip slots, where playing the clip can't help", () => {
    setupAnalyzerTracks([
      { path: MAIN, id: "main", analyzer: sessionAnalyzer },
    ]);

    const { audioAnalysis } = readOneTrack({
      path: "mt",
      include: ["audio-analysis"],
      analysisRange: "s5",
    });

    expect(audioAnalysis).toMatch(
      /^clip s5: nothing measured \(clips measured: s2, s3\)\. This track has no clip slots: read bars instead\.$/m,
    );
  });

  it("asks the user to launch the clip for a caller without ppal-playback", () => {
    setupAnalyzerTracks([{ path: T0, id: "t0", analyzer: sessionAnalyzer }]);

    const { audioAnalysis } = readOneTrack(
      { path: "t0", include: ["audio-analysis"], analysisRange: "s5" },
      { playbackAvailable: false },
    );

    expect(audioAnalysis).toMatch(
      /^clip s5: nothing measured \(clips measured: s2, s3\)\. Ask the user to launch it and let it play, then read again\.$/m,
    );
  });

  it("says nothing was measured for a clip when the analyzer stops answering", () => {
    setupAnalyzerTracks([
      {
        path: T0,
        id: "t0",
        analyzer: (request) =>
          request.slot === 3 ? null : sessionAnalyzer(request),
      },
    ]);

    expect(audioLines({ analysisRange: "s2", analysisCompare: "s3" })[1]).toBe(
      "clip s3: nothing measured. Play it (ppal-playback play-session-clips with endAfter), then read again.",
    );
  });

  it("points song bars that weren't measured at the slots that were", () => {
    setupAnalyzerTracks([{ path: T0, id: "t0", analyzer: sessionAnalyzer }]);

    expect(audioLines({ analysisRange: "1-4" }).at(-1)).toBe(
      'bars 1-4: nothing measured (measured: 12-15, 17-18). This track played Session clips (s2, s3): read one with analysisRange "s2".',
    );
  });

  it("reads the reference over the clip's bars", () => {
    const heard = setupAnalyzerTracks([
      { path: T0, id: "t0", analyzer: sessionAnalyzer },
      {
        path: String(livePath.track(3)),
        id: "ref",
        analyzer: (request) =>
          reading([Number(request.from), Number(request.to)]),
      },
    ]);

    audioLines({ analysisRange: "s2", analysisReference: "t3" });

    expect(heard.at(-1)).toStrictEqual(
      expect.objectContaining({ deviceId: "ref-analyzer", from: 12, to: 15 }),
    );
  });
});
