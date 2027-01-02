// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { type ToolCall } from "#evals/chat/shared/types.ts";
import { TOOLS } from "#evals/shared/tool-names.ts";
import { type EvalTurnResult } from "../../../../types.ts";
import { addsDynamicsTo, readsBarsOf } from "./dynamics-checks.ts";

const turnsWith = (call: ToolCall): EvalTurnResult[] => [
  {
    turnIndex: 0,
    userMessage: "",
    assistantResponse: "",
    toolCalls: [call],
    durationMs: 0,
  },
];

describe("readsBarsOf", () => {
  const read = (heading: string, path = "t5,t6"): EvalTurnResult[] =>
    turnsWith({
      name: TOOLS.readTrack,
      args: { path, include: ["audio-analysis"] },
      result: `[{audioAnalysis:"${heading}: pk -2 lufs -9"}]`,
      isError: false,
    });

  it.each([
    ["bars 1-8 (16 s)", true],
    ["bars 1-4 (8 s, before your last change)", true],
    ["bars 1-8 (measured 1-2, 5-6, 8 s)", true],
    ["bars 1-3 (6 s)", false],
    ["bar 5 (2 s)", false],
    ["bars 1-8 (measured 1-2, 4 s)", false],
    ["Nothing measured in bars 1-8", false],
  ])("wants four measured bars: %s", (heading, expected) => {
    expect(readsBarsOf(read(heading), "t6", 4)).toBe(expected);
  });

  it("wants the track itself", () => {
    expect(readsBarsOf(read("bars 1-8 (16 s)", "t5"), "t6", 4)).toBe(false);
  });
});

describe("addsDynamicsTo", () => {
  const create = (
    args: Record<string, unknown>,
    isError = false,
  ): EvalTurnResult[] =>
    turnsWith({ name: TOOLS.createDevice, args, result: "{}", isError });

  it("pairs each device with its own path", () => {
    const turns = create({
      deviceName: "Saturator, Utility",
      path: "t5/d+, t6/d+",
    });

    expect(addsDynamicsTo(turns, "t5")).toBe(true);
    expect(addsDynamicsTo(turns, "t6")).toBe(false);
  });

  it("puts one device on every path", () => {
    const turns = create({ deviceName: "Limiter", path: "t5/d0,t6/d0" });

    expect(addsDynamicsTo(turns, "t6")).toBe(true);
  });

  it("doesn't count a call that failed", () => {
    const turns = create({ deviceName: "Limiter", path: "t6/d0" }, true);

    expect(addsDynamicsTo(turns, "t6")).toBe(false);
  });

  it("doesn't count an error in prose when the transport sets no flag", () => {
    const call = {
      name: TOOLS.createDevice,
      args: { deviceName: "Limiter", path: "t6/d0" },
    };

    expect(
      addsDynamicsTo(turnsWith({ ...call, result: "Error: no track" }), "t6"),
    ).toBe(false);
    expect(
      addsDynamicsTo(turnsWith({ ...call, result: '{id:"7"}' }), "t6"),
    ).toBe(true);
  });
});
