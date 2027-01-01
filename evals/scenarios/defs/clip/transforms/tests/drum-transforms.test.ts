// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  type CustomAssertion,
  type EvalTurnResult,
  type ToolCall,
} from "../../../../types.ts";
import { drumTransforms } from "../drum-transforms.ts";

const grader = (description: string): CustomAssertion =>
  drumTransforms.assertions.find(
    (a) => a.type === "custom" && a.description === description,
  ) as CustomAssertion;

const update = (transforms: string): ToolCall => ({
  name: "ppal-update-clip",
  args: { path: "t0/s0", transforms },
  result: `{id:"1",noteCount:32}`,
});

const turnsWithCalls = (turn: number, calls: ToolCall[]): EvalTurnResult[] =>
  Array.from({ length: 5 }, (_, i) => ({
    turnIndex: i,
    userMessage: "u",
    assistantResponse: "a",
    toolCalls: i === turn ? calls : [],
    durationMs: 1,
  }));

describe("drumTransforms graders", () => {
  const crescendo =
    "crescendo uses velocity ramp scoped to hats in last 2 beats";
  const lfo = "LFO targets hats before the crescendo, no ramp re-applied";

  it("turn 2 grades the call that fixed a wrong time range", () => {
    const calls = [
      update("Ab1 2|1-2|4.75: velocity = ramp(20, 127)"),
      update("Ab1 2|3-2|4.75: velocity = ramp(20, 127)"),
    ];

    expect(grader(crescendo).assert(turnsWithCalls(2, calls))).toBe(true);
  });

  it("turn 2 fails when the only call has the wrong time range", () => {
    const calls = [update("Ab1 2|1-2|4.75: velocity = ramp(20, 127)")];

    expect(() => grader(crescendo).assert(turnsWithCalls(2, calls))).toThrow(
      "time range should cover 2|3",
    );
  });

  it("turn 3 still fails a ramp re-applied in an earlier call", () => {
    const calls = [
      update("Ab1 1|1-<2|3: velocity = ramp(20, 127)"),
      update("Ab1 1|1-<2|3: velocity += 20 * sin(n/4)"),
    ];

    expect(() => grader(lfo).assert(turnsWithCalls(3, calls))).toThrow(
      "should not re-apply ramp",
    );
  });

  it.each([
    "1|*-<2|3",
    "1|1-<2|3",
    "1|1-2|2.5",
    "1|1-2|2.75",
    "1|1-2|2.99",
    "1|1-<2|3-n/16",
  ])("turn 3 accepts %s as the hats before the crescendo", (range) => {
    const calls = [update(`Ab1 ${range}: velocity = 64 + 63*sin(1bar)`)];

    expect(grader(lfo).assert(turnsWithCalls(3, calls))).toBe(true);
  });

  it("turn 3 accepts the range split over two lines, or before the pitch", () => {
    const calls = [
      update(
        "1|* G#1: velocity += 20*sin(1bar)\nG#1 2|1-<2|3: velocity += 20*sin(1bar)",
      ),
    ];

    expect(grader(lfo).assert(turnsWithCalls(3, calls))).toBe(true);
  });

  it.each([
    ["no time range", "Ab1", 0, 8],
    ["a closed end on the crescendo", "Ab1 1|1-2|3", 0, 1],
    ["whole bars through the crescendo", "Ab1 1|*-2|*", 0, 8],
    ["only bar 1", "Ab1 1|*", 4, 0],
    ["a late start", "Ab1 1|2-<2|3", 2, 0],
  ])("turn 3 fails %s", (_, selector, missed, extra) => {
    const calls = [update(`${selector}: velocity = 64 + 63*sin(1bar)`)];

    expect(() => grader(lfo).assert(turnsWithCalls(3, calls))).toThrow(
      `missed ${missed} of those hats, hit ${extra} other notes`,
    );
  });

  it("turn 3 fails when a later line reaches into the crescendo", () => {
    const calls = [
      update(
        "Ab1 1|*-<2|3: velocity = 64 + 63*sin(1bar)\nAb1: velocity += 10*sin(n/4)",
      ),
    ];

    expect(() => grader(lfo).assert(turnsWithCalls(3, calls))).toThrow(
      "missed 0 of those hats, hit 8 other notes",
    );
  });

  it("turn 3 accepts a where() that picks the hats before the crescendo", () => {
    const calls = [
      update("Ab1 where(note.start < 6): velocity = 64 + 63*sin(1bar)"),
    ];

    expect(grader(lfo).assert(turnsWithCalls(3, calls))).toBe(true);
  });

  it.each([
    [
      "an exclusive end on the last hat",
      "Ab1 1|1-<2|2.5: velocity = 64 + 63*sin(1bar)",
      "missed 1",
    ],
    [
      "a later line with no pitch, which also hits the kick and snare",
      "Ab1 1|*: velocity = 64 + 63*sin(1bar)\n2|1-<2|3: velocity = 64 + 63*sin(1bar)",
      "hit 3",
    ],
    [
      "a flat velocity on some of the hats",
      "Ab1 1|*: velocity = 64 + 63*sin(1bar)\nAb1 2|1-<2|3: velocity = 80",
      "missed 4",
    ],
    [
      "a flat velocity over the crescendo",
      "Ab1 1|*-<2|3: velocity = 64 + 63*sin(1bar)\nAb1 2|3-2|*: velocity = 80",
      "hit 8",
    ],
  ])("turn 3 fails %s", (_, transforms, message) => {
    const calls = [update(transforms)];

    expect(() => grader(lfo).assert(turnsWithCalls(3, calls))).toThrow(message);
  });
});
