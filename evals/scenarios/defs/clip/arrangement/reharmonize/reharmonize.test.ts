// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { TOOLS } from "#evals/shared/tool-names.ts";
import { formatMidiJson } from "#src/notation/midi-json/midi-json-notation.ts";
import { noteNameToMidi } from "#src/shared/pitch.ts";
import {
  type CustomAssertion,
  type EvalTurnResult,
  type StateAssertion,
} from "../../../../types.ts";
import {
  reharmonize,
  reharmonizeRecheck,
  reharmonizeVague,
} from "./reharmonize.ts";

const trackCheck = (track: number): StateAssertion =>
  reharmonize.assertions.find(
    (a) =>
      a.type === "state" &&
      a.tool === TOOLS.readTrack &&
      (a.args as { path?: string }).path === `t${track}`,
  ) as StateAssertion;

const passes = (assertion: StateAssertion, result: unknown): boolean =>
  (assertion.expect as (result: unknown) => boolean)(result);

const KEYS = [
  { name: "Keys A", path: "t2[1|1]", arrangementLength: "4bar" },
  { name: "Keys B", path: "t2[5|1]", arrangementLength: "4bar" },
];

describe("reharmonize clip layout check", () => {
  it("passes the clips as seeded, in any order", () => {
    const read = { sessionClipCount: 0, arrangementClips: KEYS.toReversed() };

    expect(passes(trackCheck(2), read)).toBe(true);
  });

  it("passes the empty Producer Pal track", () => {
    expect(passes(trackCheck(4), {})).toBe(true);
  });

  it.each([
    ["a moved clip", [KEYS[0], { ...KEYS[1], path: "t2[9|1]" }], 0],
    ["a resized clip", [KEYS[0], { ...KEYS[1], arrangementLength: "8bar" }], 0],
    ["an extra clip", [...KEYS, { ...KEYS[1], path: "t2[9|1]" }], 0],
    ["a missing clip", [KEYS[0]], 0],
    ["a session clip", KEYS, 1],
  ])("fails %s", (_, arrangementClips, sessionClipCount) => {
    const check = trackCheck(2);
    const read = { sessionClipCount, arrangementClips };

    expect(passes(check, read)).toBe(false);
    expect(check.explain?.(read)).toContain(
      'expected "Keys A t2[1|1] 4bar, Keys B t2[5|1] 4bar", got "',
    );
  });
});

describe("reharmonize route signal", () => {
  const signal = reharmonizeRecheck.assertions.find(
    (a) => a.type === "custom",
  ) as CustomAssertion;

  const turnsCalling = (...names: string[]): EvalTurnResult[] => [
    {
      turnIndex: 0,
      userMessage: "",
      assistantResponse: "",
      durationMs: 0,
      toolCalls: names.map((name) => ({ name, args: {}, result: "{}" })),
    },
  ];

  it("passes when only reads and updates were used", () => {
    expect(signal.assert(turnsCalling(TOOLS.readClip, TOOLS.updateClip))).toBe(
      true,
    );
  });

  it("names the clip tools that were used", () => {
    expect(() =>
      signal.assert(turnsCalling(TOOLS.duplicate, TOOLS.duplicate)),
    ).toThrow("called ppal-duplicate");
  });
});

describe("reharmonize keys voicing check", () => {
  const voicingCheck = (scenario: typeof reharmonize): StateAssertion =>
    scenario.assertions.find(
      (a) =>
        a.type === "state" &&
        (a.args as { path?: string }).path === "t2[1|1],t1[1|1]",
    ) as StateAssertion;

  const midiJson = (bars: string[][]): { notes: string } => ({
    notes: formatMidiJson(
      bars.flatMap((names, bar) =>
        names.map((name) => ({
          pitch: noteNameToMidi(name) as number,
          start_time: bar * 4,
          duration: 4,
          velocity: 100,
        })),
      ),
    ),
  });

  // Keys A with F-A-C-F in bar 2, over a bass playing the roots.
  const read = [
    midiJson([
      ["A2", "C3", "E3", "G3"],
      ["F3", "A3", "C4", "F4"],
      ["G2", "B2", "D3", "F3"],
      ["C3", "E3", "G3", "B3"],
    ]),
    midiJson([["A1"], ["D2"], ["G1"], ["C2"]]),
  ];

  it("counts the bass toward the chord for a vague request", () => {
    expect(passes(voicingCheck(reharmonizeVague), read)).toBe(true);
  });

  it("asks the keys for the root when the rules were spelled out", () => {
    const check = voicingCheck(reharmonize);

    expect(passes(check, read)).toBe(false);
    expect(check.explain?.(read)).toContain("bar 2 isn't Dm7: no D");
  });

  it("fails when a clip can't be read back", () => {
    const check = voicingCheck(reharmonizeVague);

    expect(passes(check, [read[0]])).toBe(false);
    expect(check.explain?.([read[0]])).toContain("clip notes missing");
  });
});
