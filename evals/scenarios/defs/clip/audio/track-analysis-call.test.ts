// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { TOOLS } from "#evals/shared/tool-names.ts";
import { analysisArg, isTrackAnalysisCall } from "./track-analysis-call.ts";

describe("isTrackAnalysisCall", () => {
  it.each([
    [["audio-analysis"], true],
    [["devices", "audio-analysis"], true],
    ['["audio-analysis"]', true],
    [["audio"], true],
    [["devices", "audio"], true],
    ['["audio"]', true],
    [["sample-audio"], false],
    [["session-clips", "sample"], false],
    [undefined, false],
  ])("reads include %j as %s", (include, expected) => {
    expect(
      isTrackAnalysisCall({ name: TOOLS.readTrack, args: { include } }),
    ).toBe(expected);
  });

  it("counts no other tool", () => {
    expect(
      isTrackAnalysisCall({
        name: TOOLS.readClip,
        args: { include: ["audio-analysis"] },
      }),
    ).toBe(false);
  });
});

describe("analysisArg", () => {
  it.each([
    ["analysisRange", "audioRange"],
    ["analysisCompare", "audioCompare"],
    ["analysisReference", "audioReference"],
    ["analysisReferenceRange", "audioReferenceRange"],
  ] as const)("reads %s under either name", (param, old) => {
    expect(analysisArg({ [param]: "t5" }, param)).toBe("t5");
    expect(analysisArg({ [old]: "t5" }, param)).toBe("t5");
    expect(analysisArg({}, param)).toBe("");
  });
});
