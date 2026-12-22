// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { type TokenUsage } from "#webui/chat/sdk/types";
import {
  leftOutNextTurn,
  looksTruncated,
  recordedSteps,
} from "#webui/components/chat/assistant/helpers/step-usage";
import { type UIPart } from "#webui/types/messages";

const WINDOW = 10_000;

const step = (inputTokens: number, outputTokens = 50): TokenUsage => ({
  inputTokens,
  outputTokens,
  contextLength: WINDOW,
  contextModel: "lmstudio/qwen",
});

const within = (usage: TokenUsage) => ({ usage, leftOut: 0 });

const thinking = (usage: TokenUsage) => ({ usage, thought: true });

const plain = (usage: TokenUsage) => ({ usage, thought: false });

describe("looksTruncated", () => {
  it("doesn't warn when a new turn leaves out the last turn's reasoning", () => {
    // Turn 1: three tool steps, each thinking ~800 tokens. Its last step was
    // sent the first two steps' reasoning; turn 2 isn't, so it starts smaller.
    const earlier = [thinking(step(2000, 850)), thinking(step(4000, 850))];
    const last = step(6000, 850);
    const turn2 = step(6000 - 1600 + 200 + 10);

    expect(
      looksTruncated(turn2, { usage: last, leftOut: leftOutNextTurn(earlier) }),
    ).toBe(false);
  });

  it("warns when a step within a turn sends less than the one before", () => {
    expect(looksTruncated(step(5000), within(step(7000)))).toBe(true);
  });

  it("warns when a step within a turn sends exactly as much as the one before", () => {
    expect(looksTruncated(step(7000), within(step(7000)))).toBe(true);
  });

  it("doesn't warn while the input grows", () => {
    expect(looksTruncated(step(7001), within(step(7000)))).toBe(false);
  });

  it("warns when a new turn falls below the last turn less its earlier reasoning", () => {
    const earlier = [thinking(step(4000, 850)), thinking(step(6000, 850))];
    const prev = { usage: step(9500), leftOut: leftOutNextTurn(earlier) };

    expect(looksTruncated(step(7800), prev)).toBe(true);
    expect(looksTruncated(step(7801), prev)).toBe(false);
  });

  it("warns of a small cut after a turn of steps that didn't reason", () => {
    const earlier = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) =>
      plain(step(i * 500, 150)),
    );
    const prev = { usage: step(5000, 150), leftOut: leftOutNextTurn(earlier) };

    expect(looksTruncated(step(4900), prev)).toBe(true);
  });

  it("warns when a turn after a single-step turn sends no more than it", () => {
    expect(looksTruncated(step(8000), within(step(9000)))).toBe(true);
  });

  it("doesn't compare steps of different models", () => {
    expect(
      looksTruncated(
        { ...step(3500), contextModel: "ollama/b" },
        within(step(4000)),
      ),
    ).toBe(false);
  });

  it.each<[string, TokenUsage, TokenUsage]>([
    ["this step's", { inputTokens: 3000 }, step(4000)],
    ["the previous step's", step(3000), { inputTokens: 4000 }],
    [
      "either step's (a cloud model)",
      { inputTokens: 3000 },
      { inputTokens: 4000 },
    ],
  ])("doesn't warn when %s window size is unknown", (_name, usage, prev) => {
    expect(looksTruncated(usage, within(prev))).toBe(false);
  });

  it("doesn't warn without a step to compare with", () => {
    expect(looksTruncated(step(3000), undefined)).toBe(false);
  });

  it("doesn't warn when either input count is missing", () => {
    expect(looksTruncated({ contextLength: WINDOW }, within(step(4000)))).toBe(
      false,
    );
    expect(looksTruncated(step(3000), within({ contextLength: WINDOW }))).toBe(
      false,
    );
  });
});

describe("leftOutNextTurn", () => {
  it("adds up the output of the steps that reasoned, missing counts as none", () => {
    expect(
      leftOutNextTurn([
        thinking(step(100, 850)),
        plain(step(200, 150)),
        thinking({ inputTokens: 300 }),
      ]),
    ).toBe(850);
  });

  it("is 0 for a turn with a single step", () => {
    expect(leftOutNextTurn([])).toBe(0);
  });
});

describe("recordedSteps", () => {
  const tool = (id: string): UIPart => ({
    type: "tool",
    id,
    name: "x",
    args: {},
    result: "",
  });

  it("marks each step by whether a thought came since the step before", () => {
    const parts: UIPart[] = [
      { type: "thought", content: "Need the tracks." },
      tool("t1"),
      { type: "step-usage", usage: step(1000) },
      tool("t2"),
      { type: "step-usage", usage: step(2000) },
      { type: "thought", content: "Now the clips." },
      { type: "text", content: "Reading clips." },
      tool("t3"),
      { type: "step-usage", usage: step(3000) },
      { type: "thought", content: "Done." },
      { type: "text", content: "All set." },
    ];

    expect(recordedSteps(parts)).toStrictEqual([
      thinking(step(1000)),
      plain(step(2000)),
      thinking(step(3000)),
    ]);
  });
});
