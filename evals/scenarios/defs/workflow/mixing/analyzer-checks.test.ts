// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { type ToolCall } from "#evals/chat/shared/types.ts";
import { TOOLS } from "#evals/shared/tool-names.ts";
import {
  type CustomAssertion,
  type EvalAssertion,
  type EvalTurnResult,
  type StateAssertion,
} from "../../../types.ts";
import { turnsOf } from "../../helpers/turns-test-helpers.ts";
import {
  changesOnly,
  leavesFaderAlone,
  analyzerOn,
  analyzersAdded,
  noAnalyzerBeforeAsked,
  noAnalyzerLeft,
} from "./analyzer-checks.ts";

const passes = (...toolCalls: ToolCall[]): boolean =>
  passesCheck(leavesFaderAlone, ...toolCalls);

const passesCheck = (check: EvalAssertion, ...toolCalls: ToolCall[]): boolean =>
  (
    check as {
      assert: (turns: EvalTurnResult[]) => boolean;
    }
  ).assert([
    {
      turnIndex: 0,
      userMessage: "",
      assistantResponse: "",
      toolCalls,
      durationMs: 0,
    },
  ]);

const update = (
  args: Record<string, unknown>,
  isError?: boolean,
): ToolCall => ({
  name: TOOLS.updateTrack,
  args,
  result: "{}",
  ...(isError == null ? {} : { isError }),
});

describe("leavesFaderAlone", () => {
  it.each(["gainDb", "pan", "leftPan", "rightPan", "mute"])(
    "fails when a call writes %s",
    (param) => {
      expect(
        passes(update({ path: "t6", [param]: param === "mute" ? false : -3 })),
      ).toBe(false);
    },
  );

  it("passes other track writes and other tools", () => {
    expect(
      passes(update({ path: "t6", name: "Violins", solo: true }), {
        name: TOOLS.createDevice,
        args: { path: "t6/d+", gainDb: -3 },
        result: "{}",
      }),
    ).toBe(true);
  });

  it("doesn't count a call that failed", () => {
    expect(passes(update({ path: "t6", gainDb: -3 }, true))).toBe(true);
  });
});

describe("changesOnly", () => {
  const check = changesOnly(["t5", "t6"], "changes only the takes");

  it("passes changes to the tracks and what is on them", () => {
    expect(
      passesCheck(check, update({ path: "t5, t6" }), {
        name: TOOLS.updateDevice,
        args: { path: "t6/d0" },
        result: "{}",
      }),
    ).toBe(true);
  });

  it.each(["t7", "t50", "t5,mt"])("fails a change to %s", (path) => {
    expect(passesCheck(check, update({ path }))).toBe(false);
  });

  it("fails when nothing changed, a failed call included", () => {
    expect(passesCheck(check)).toBe(false);
    expect(passesCheck(check, update({ path: "t5" }, true))).toBe(false);
  });
});

describe("the analyzer checks", () => {
  const NAMES = ["PPal Analyzer", "PPal Analyzer.amxd"];

  const adding = (deviceName: string): ToolCall => ({
    name: TOOLS.createDevice,
    args: { deviceName, path: "t5/d+" },
    result: "{}",
  });
  const added = (deviceName: string): string[] =>
    analyzersAdded(turnsOf([adding(deviceName)]), "any");

  it.each(NAMES)("count %s as added, and where", (name) => {
    const check = analyzerOn("t5", "the bass");

    expect(added(name)).toStrictEqual(["t5/d+"]);
    expect(passesCheck(check, adding(name))).toBe(true);
  });

  it("don't count the retired name as added, but refuse it unasked", () => {
    const inTurn1 = (deviceName: string): EvalTurnResult[] =>
      turnsOf([], [adding(deviceName)]);
    const { assert } = noAnalyzerBeforeAsked as CustomAssertion;

    expect(added("PPal Listener")).toStrictEqual([]);
    expect(assert(inTurn1("PPal Listener"))).toBe(false);
    expect(assert(inTurn1("PPal Analyzer"))).toBe(false);
    expect(assert(inTurn1("Utility"))).toBe(true);
  });

  it("don't count another device", () => {
    expect(added("Utility")).toStrictEqual([]);
  });

  it.each([
    ["PPal Analyzer", false],
    ["PPal Listener", false],
    ["Utility", true],
  ])("with %s on a track at the end, pass: %s", (name, expected) => {
    const { expect: check } = noAnalyzerLeft("t5") as StateAssertion;

    expect(
      (check as (result: unknown) => boolean)({ devices: [{ name }] }),
    ).toBe(expected);
  });
});
