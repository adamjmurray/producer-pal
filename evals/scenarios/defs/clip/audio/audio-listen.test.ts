// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { loadScenarios } from "../../../load-scenarios/load-scenarios.ts";
import {
  type CustomAssertion,
  type EvalTurnResult,
  type ToolCall,
} from "../../../types.ts";
import { audioListen } from "./audio-listen.ts";

const [askedForSampleAudio, repeatsSpokenWords] = audioListen.assertions.filter(
  (assertion): assertion is CustomAssertion => assertion.type === "custom",
) as [CustomAssertion, CustomAssertion];

const turn = (extra: Partial<EvalTurnResult>): EvalTurnResult[] => [
  {
    turnIndex: 1,
    userMessage: "Listen",
    assistantResponse: "",
    toolCalls: [],
    durationMs: 0,
    ...extra,
  },
];

const readClip = (include: unknown, extra: Partial<ToolCall> = {}) =>
  turn({
    toolCalls: [
      {
        name: "ppal-read-clip",
        args: { path: "t5/s0", include },
        result: "{}",
        isError: false,
        ...extra,
      },
    ],
  });

describe("audio-listen", () => {
  it("loads with sample audio on, for models that hear only", () => {
    const [scenario] = loadScenarios({ testIds: ["audio-listen"] });

    expect(scenario?.sampleAudio).toBe(true);
    expect(scenario?.requires?.hearsAudio).toBe(true);
  });

  it("doesn't name the tool, the include or the words in the prompt", () => {
    expect(audioListen.messages.join(" ")).not.toMatch(
      /ppal|read-clip|sample|walrus/i,
    );
  });

  it.each([[["sample-audio"]], [["timing", "sample-audio"]], ["sample-audio"]])(
    "accepts a clip read with include %j",
    (include) => {
      expect(askedForSampleAudio.assert(readClip(include))).toBe(true);
    },
  );

  it("refuses a read without the audio, one that failed, and another tool", () => {
    const include = ["sample-audio"];

    expect(askedForSampleAudio.assert(readClip(["sample"]))).toBe(false);
    expect(askedForSampleAudio.assert(readClip(undefined))).toBe(false);
    expect(
      askedForSampleAudio.assert(readClip(include, { isError: true })),
    ).toBe(false);
    expect(
      askedForSampleAudio.assert(
        readClip(include, { name: "ppal-read-track" }),
      ),
    ).toBe(false);
  });

  it.each([
    ['A voice says "The purple walrus is dancing."', true],
    ["I hear PURPLE-WALRUS", true],
    ["A 1.9 second mono recording of speech", false],
  ])("grades the reply %j as %s", (assistantResponse, heard) => {
    expect(repeatsSpokenWords.assert(turn({ assistantResponse }))).toBe(heard);
  });
});
