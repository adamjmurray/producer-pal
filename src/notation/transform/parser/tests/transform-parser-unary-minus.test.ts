// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { type ExpressionNode } from "#src/notation/transform/parser/transform-parser.ts";
import { parseAssignments } from "../../tests/parser/parse-test-helpers.ts";

const VELOCITY = { type: "variable", namespace: "note", name: "velocity" };

/**
 * @param source - An expression
 * @returns Its AST
 */
function parseExpression(source: string): ExpressionNode {
  return parseAssignments(`deviation = ${source}`)[0]!.expression;
}

describe("Transform Parser - unary minus", () => {
  it.each([
    ["-5", -5],
    ["- 5", -5],
    ["-.5", -0.5],
    ["-/* note */5", -5],
    ["- -5", 5],
    ["-(5)", -5],
    ["-n/4", { type: "nDuration", wholeNoteFraction: -0.25 }],
    ["- n/4", { type: "nDuration", wholeNoteFraction: -0.25 }],
    ["-(n/4)", { type: "nDuration", wholeNoteFraction: -0.25 }],
    ["-2bar", { type: "barDuration", bars: -2 }],
    ["- 2bar", { type: "barDuration", bars: -2 }],
  ])("folds %s into one signed literal", (source, expected) => {
    expect(parseExpression(source)).toStrictEqual(expected);
  });

  it("reads any other operand as 0 - value", () => {
    expect(parseExpression("-note.velocity")).toStrictEqual({
      type: "subtract",
      left: 0,
      right: VELOCITY,
    });
  });

  it("binds tighter than a binary operator on its right", () => {
    expect(parseExpression("-note.velocity % 4")).toStrictEqual({
      type: "modulo",
      left: { type: "subtract", left: 0, right: VELOCITY },
      right: 4,
    });
  });

  it.each(["-C3", "-(C3)", "min(- C3, 5)"])(
    "refuses a negated pitch name: %s",
    (source) => {
      expect(() => parseExpression(source)).toThrow(
        "a pitch name can't be negated (got -C3) — use a number instead.",
      );
    },
  );

  it.each([
    ["-v80", "v80 is a shorthand, not a value"],
    ["-foo(1)", "unknown function foo()"],
    ["-ratchet(2)", "ratchet() is a note-count operation, not a value"],
    ["-n5", "durations need a denominator"],
  ])("keeps the targeted error behind a minus: %s", (source, message) => {
    expect(() => parseExpression(source)).toThrow(message);
  });
});
