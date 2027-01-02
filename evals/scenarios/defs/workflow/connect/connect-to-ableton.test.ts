// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { type CustomAssertion, type ToolCall } from "../../../types.ts";
import { connectToAbleton } from "./connect-to-ableton.ts";

const call = (
  name: string,
  args: Record<string, unknown> = {},
  result = "{connected:true}",
): ToolCall => ({ name, args, result });

const WHOLE = call("ppal-connect");
const part = (page: number): ToolCall =>
  call(
    "ppal-connect",
    page === 1 ? {} : { page },
    `(Connecting: part ${page} of 3)\n\n# Producer Pal Skills`,
  );

/**
 * @param toolCalls - The calls the model made
 * @returns Whether the "no extraneous calls" check passed
 */
function grade(toolCalls: ToolCall[]): boolean {
  const check = connectToAbleton.assertions.find(
    (a): a is CustomAssertion => a.type === "custom",
  );

  return (
    check?.assert([
      {
        turnIndex: 0,
        userMessage: "u",
        assistantResponse: "a",
        toolCalls,
        durationMs: 1,
      },
    ]) ?? false
  );
}

describe("connect-to-ableton's extraneous call check", () => {
  it.each([
    ["one whole connect", [WHOLE]],
    ["a connect in parts", [part(1), part(2), part(3)]],
    ["reads after connecting", [WHOLE, call("ppal-read-live-set")]],
  ])("passes %s", (_name, calls) => {
    expect(grade(calls)).toBe(true);
  });

  it.each([
    ["a repeated whole connect", [WHOLE, WHOLE]],
    ["a repeated first part", [part(1), part(2), part(3), part(1)]],
    ["a repeated later part", [part(1), part(2), part(2)]],
    [
      "asking for a part of a whole result",
      [WHOLE, call("ppal-connect", { page: 2 })],
    ],
  ])("fails %s", (_name, calls) => {
    expect(() => grade(calls)).toThrow("ppal-connect called more than once");
  });

  it("fails a repeated Live Set read and any other tool", () => {
    const read = call("ppal-read-live-set");

    expect(() => grade([WHOLE, read, read])).toThrow(
      "ppal-read-live-set called more than once",
    );
    expect(() => grade([WHOLE, call("ppal-delete")])).toThrow(
      "Unexpected tool call: ppal-delete",
    );
  });
});
