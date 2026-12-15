// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { functionCalls } from "#src/notation/transform/helpers/functions/function-calls.ts";
import {
  parse,
  type TransformAssignment,
} from "#src/notation/transform/parser/transform-parser.ts";

function namesIn(source: string): string[] {
  const [statement] = parse(source) as TransformAssignment[];

  return [...functionCalls(statement?.expression)].map((call) => call.name);
}

describe("functionCalls", () => {
  it("yields nothing for a number or a missing node", () => {
    expect(namesIn("velocity = 100")).toStrictEqual([]);
    expect([...functionCalls(undefined)]).toStrictEqual([]);
  });

  it("yields outer calls before the calls in their arguments", () => {
    expect(namesIn("velocity = clamp(round(rand()), 1, abs(5))")).toStrictEqual(
      ["clamp", "round", "rand", "abs"],
    );
  });

  it("finds calls on both sides of an operator", () => {
    expect(namesIn("velocity = min(1, 2) + max(3, 4) * abs(-5)")).toStrictEqual(
      ["min", "max", "abs"],
    );
  });
});
