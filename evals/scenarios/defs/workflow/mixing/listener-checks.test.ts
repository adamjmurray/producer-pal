// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { type ToolCall } from "#evals/chat/shared/types.ts";
import { TOOLS } from "#evals/shared/tool-names.ts";
import { type EvalAssertion, type EvalTurnResult } from "../../../types.ts";
import { changesOnly, leavesFaderAlone } from "./listener-checks.ts";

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
