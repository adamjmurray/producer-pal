// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// An analyzer read says when its bars were measured against Producer Pal's last
// change to the Set.

import { beforeEach, describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { readOneTrack } from "../../../read-track.ts";
import {
  lastMixChange,
  noteMixChange,
  resetMixChange,
} from "../../../helpers/audio/mix-change.ts";
import { type AnalyzerReply } from "../../../helpers/audio/analyzer-reading.ts";
import {
  analyzerOf,
  reading,
  setupAnalyzerTracks,
  T0,
} from "./analyzer-fixtures.ts";

const REPLAY =
  "Bars from before your last change don't include it: play them again (ppal-playback play-arrangement with endTime; Session clip/scene: endAfter), then read.";

// The last change lands at 5000 ms.
const CHANGE_AT = 5000;

function audioLines(args: Record<string, unknown> = {}): string[] {
  const audio = readOneTrack({
    path: "t0",
    include: ["audio-analysis"],
    ...args,
  }).audioAnalysis;

  // Without the two closing lines.
  return String(audio).split("\n").slice(0, -2);
}

function measuredAt(first: number, last: number): Partial<AnalyzerReply> {
  return { firstHeardAt: first, lastHeardAt: last };
}

describe("readOneTrack include audio-analysis, measured before or after a change", () => {
  beforeEach(() => {
    resetMixChange();
    noteMixChange("ppal-update-device", {}, CHANGE_AT);
  });

  it.each([
    [
      "before",
      measuredAt(1000, 2000),
      "bars 1-4 (7.3 s, before your last change)",
      [REPLAY],
    ],
    [
      "partly before",
      measuredAt(1000, 6000),
      "bars 1-4 (7.3 s, partly before your last change)",
      [REPLAY],
    ],
    ["after", measuredAt(6000, 7000), "bars 1-4 (7.3 s)", []],
    ["with no times (an older analyzer)", {}, "bars 1-4 (7.3 s)", []],
  ])("names bars measured %s it", (_, times, label, rest) => {
    setupAnalyzerTracks([{ path: T0, id: "t0", analyzer: analyzerOf(times) }]);

    const lines = audioLines();

    expect(lines[0]).toMatch(`${label}: pk`);
    expect(lines.slice(1)).toStrictEqual(rest);
  });

  it("names both sides of a compare when one was measured before it", () => {
    setupAnalyzerTracks([
      {
        path: T0,
        id: "t0",
        analyzer: (request) =>
          reading(
            [Number(request.from), Number(request.to)],
            request.from === 5
              ? measuredAt(6000, 7000)
              : measuredAt(1000, 2000),
          ),
      },
    ]);

    const lines = audioLines({ analysisRange: "1-4", analysisCompare: "5-8" });

    expect(lines[0]).toMatch(/^bars 1-4 \(7\.3 s, before your last change\): /);
    expect(lines[1]).toMatch(/^bars 5-8 \(7\.3 s, after your last change\): /);
    expect(lines).not.toContain(REPLAY);
  });

  it("leaves the reference's timing out", () => {
    setupAnalyzerTracks([
      { path: T0, id: "t0", analyzer: analyzerOf(measuredAt(6000, 7000)) },
      {
        path: String(livePath.track(3)),
        id: "ref",
        analyzer: analyzerOf(measuredAt(1000, 2000)),
      },
    ]);

    expect(audioLines({ analysisReference: "t3" })[1]).toMatch(
      /^vs reference t3 bars 1-4 \(7\.3 s\): /,
    );
  });
});

describe("noteMixChange", () => {
  beforeEach(() => {
    resetMixChange();
  });

  it.each([
    ["ppal-select", {}],
    ["ppal-playback", {}],
    ["ppal-create-device", { deviceName: "PPal Analyzer" }],
    ["ppal-create-device", { deviceName: "PPal Analyzer.amxd" }],
    ["ppal-create-device", { deviceName: "PPal Listener" }],
    ["ppal-create-device", { deviceName: "PPal Listener.amxd" }],
    ["ppal-create-device", { deviceName: "PPalAnalyzer" }],
    ["ppal-create-device", { deviceName: "ppallistener" }],
    [
      "ppal-create-device",
      { deviceName: "Audio Effects/Max Audio Effect/PPal Analyzer" },
    ],
    [
      "ppal-create-device",
      { deviceName: "max for live/Max Audio Effect/PPal Listener.amxd" },
    ],
    ["ppal-create-device", { device: "ppal listener, PPal Analyzer" }],
  ])("ignores %s %o, which doesn't change the sound", (tool, args) => {
    noteMixChange(tool, args, 1);

    expect(lastMixChange()).toBeUndefined();
  });

  it.each([
    ["ppal-update-track", {}],
    ["ppal-create-device", { deviceName: "PPal Analyzer,EQ Eight" }],
    ["ppal-create-device", { deviceName: "My PPal Analyzer" }],
    ["ppal-create-device", { deviceName: "Analyzer" }],
    ["ppal-create-device", { deviceName: "Audio Effects/PPalAnalyzer" }],
    ["ppal-create-device", { deviceName: "Audio Effects/" }],
    ["ppal-create-device", { preset: "Warm Pad" }],
  ])("notes %s %o", (tool, args) => {
    noteMixChange(tool, args, 1);

    expect(lastMixChange()).toBe(1);
  });
});
