// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { notationHint } from "#src/notation/notation.ts";
import { chordStepHint } from "./chord-step-hint.ts";

describe("chordStepHint", () => {
  it("flags a pitch list over as many beats", () => {
    expect(chordStepHint("C3 D3 E3 F3 1|1,2,3,4")).toBe(
      "all 4 pitches play on each beat (16 notes); for one per beat, write [C3 D3 E3 F3] 1|1,2,3,4 instead",
    );
  });

  it("writes positions across bars back the short way", () => {
    expect(chordStepHint("v80 C3 E3 G3 1|1,3 2|1")).toBe(
      "all 3 pitches play on each beat (9 notes); for one per beat, write [C3 E3 G3] 1|1,3 2|1 instead",
    );
  });

  it("checks each group, reporting the first that fits", () => {
    expect(chordStepHint("C3 E3 G3 1|1,2,3,4 C4 D4 E4 2|1,2,3")).toBe(
      "all 3 pitches play on each beat (9 notes); for one per beat, write [C4 D4 E4] 2|1,2,3 instead",
    );
  });

  it.each([
    ["a chord over a different count of beats", "C3 E3 G3 1|1,2,3,4"],
    ["a dyad", "C2 G2 1|1,3"],
    ["a pitch bracket", "[C3 D3 E3] 1|1,2,3"],
    ["a repeat", "C3 E3 G3 1|1x3@n/4"],
    ["one pitch per position", "C3 1|1 D3 1|2 E3 1|3"],
    ["a list with no positions", "C3 D3 E3"],
    ["a v0 deletion", "v0 C3 E3 G3 1|1,2,3"],
    ["a v0 set earlier", "v0 C2 1|1 C3 E3 G3 2|1,2,3"],
    ["a v0 set earlier and replaced", "v0 C2 1|1 v90 C3 E3 G3 3|1,2,3"],
    ["a velocity bracket holding v0", "[v0 v80] C3 E3 G3 1|1,2,3"],
    ["a v0 after the group", "C3 E3 G3 1|1,2,3 v0 E3 1|2"],
    ["a v0 on the group's first note", "C3 E3 G3 1|1,2,3 v0 C3 1|1"],
    ["a v0 copied onto the group", "v0 E3 1|2 v100 C3 E3 G3 2|1,2,3 @2=1"],
    ["a pitch out of range", "C3 E3 G9 1|1,2,3"],
    ["a pickup before bar 1", "C3 E3 G3 1|1-n/4,1,2"],
    ["a repeated pitch", "C3 C3 E3 1|1,2,3"],
    ["a repeated position", "C3 E3 G3 1|1,1,1"],
    ["a bar copy among the positions", "C3 D3 E3 1|1 @2=1 1|2,3"],
    ["a @clear among the positions", "C3 D3 E3 1|1 @clear 1|2,3"],
    ["a velocity among the positions", "C3 D3 E3 1|1 v80 1|2 1|3"],
    ["a velocity among the pitches", "C3 v80 D3 E3 1|1,2,3"],
    ["a duration before the positions", "C3 D3 E3 n/8 1|1,2,3"],
    ["a repeat after the positions", "C3 D3 E3 1|1,2 1|3x1"],
  ])("leaves %s alone", (_label, input) => {
    expect(chordStepHint(input)).toBeNull();
  });

  it("flags a group with settings before it and a copy after", () => {
    expect(chordStepHint("n/8 p0.5 [v80 v90] C3 E3 G3 3|1,2,3 @4=3")).toBe(
      "all 3 pitches play on each beat (9 notes); for one per beat, write [C3 E3 G3] 3|1,2,3 instead",
    );
  });
});

describe("notationHint", () => {
  it("only checks bar|beat", () => {
    const line = "C3 D3 E3 1|1,2,3";

    expect(notationHint(line, undefined)).not.toBeNull();
    expect(notationHint("C3 D3 E3", "stark")).toBeNull();
    expect(notationHint("[]", "midi-json")).toBeNull();
  });
});
