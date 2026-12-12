// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { interpretNotation } from "#src/notation/stark/stark-interpreter.ts";
import { starkErrorFor as errorFor } from "./stark-error-message.ts";

// Models wrote `C4'` meaning C4, so a note takes an absolute octave or octave
// marks, never both.
describe("Stark: an absolute octave with octave marks", () => {
  it("names both fixes in the whole message", () => {
    expect(errorFor("melody: C3 E3 G3 C4' B3")).toBe(
      `Stark notation parse error at position 20 (line 1, column 21) near " B3": "C4'": use an octave number or octave marks, not both — write C4 or C'. Full syntax: the Producer Pal Skills, returned by ppal-connect.`,
    );
  });

  it.each([
    ["a lower mark", "bass: C1 G1,", "G1,", "G1 or G,"],
    ["a mark after a duration", "melody: C4/8' D", "C4/8'", "C4 or C'"],
    ["a repeat", "melody: C4'*2 D", "C4'", "C4 or C'"],
    ["stacked marks", "melody: Bb3'' C", "Bb3''", "Bb3 or Bb''"],
    ["a comma list in a voicing", "melody: [C3, E3, G3]", "C3,", "C3 or C,"],
    ["a chords-line voicing", "chords: [C3' E3]", "C3'", "C3 or C'"],
  ])("refuses it with %s", (_name, stark, token, fixes) => {
    expect(errorFor(stark)).toContain(
      `"${token}": use an octave number or octave marks, not both — write ${fixes}.`,
    );
  });

  it.each([
    ["the letter's flat", "melody: E3'b", "E3'b", "Eb3 or Eb'"],
    ["the letter's sharp", "melody: [C3 E3,#]", "E3,#", "E#3 or E#,"],
    ["the next note B", "melody: Eb3''b", "Eb3''", "Eb3 or Eb''"],
  ])("reads a glued accidental as %s", (_name, stark, token, fixes) => {
    expect(errorFor(stark)).toContain(
      `"${token}": use an octave number or octave marks, not both — write ${fixes}.`,
    );
  });

  it.each([
    ["marks alone", "melody: C' D, E''"],
    ["octaves alone", "melody: C4 D3 [C3 E3 G3]"],
    ["a chord symbol with a mark", "chords: C7' G7,"],
  ])("still parses %s", (_name, stark) => {
    expect(() => interpretNotation(stark)).not.toThrow();
  });

  it("leaves a chord symbol's quality to the chords-line hint", () => {
    expect(errorFor("chords: C7'x")).not.toContain("not both");
  });
});
