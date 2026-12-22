// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { type LanguageModel, type ModelMessage, streamText } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { processCliStream } from "../stream.ts";
import {
  DEFAULT_MAX_TOKENS,
  LOCAL_MAX_TOKENS,
  defaultMaxOutputTokens,
  runModelTurn,
} from "./model-turn.ts";

vi.mock(import("ai"), async (importOriginal) => ({
  ...(await importOriginal()),
  streamText: vi.fn(),
}));
vi.mock(import("../stream.ts"), () => ({ processCliStream: vi.fn() }));

const model = {} as LanguageModel;
const usage = {
  inputTokens: 5,
  outputTokens: 2,
  totalTokens: 7,
  inputTokenDetails: {},
  outputTokenDetails: {},
};
const reply: ModelMessage[] = [{ role: "assistant", content: "hi" }];

/** Make streamText report one step through the `onStepEnd` the turn passed. */
function stubStream(): void {
  vi.mocked(streamText).mockImplementation(((options: {
    onStepEnd?: (event: unknown) => void;
  }) => {
    options.onStepEnd?.({ usage, performance: undefined });

    return { responseMessages: Promise.resolve(reply) };
  }) as unknown as typeof streamText);
}

describe("runModelTurn", () => {
  beforeEach(() => {
    vi.mocked(streamText).mockReset();
    vi.mocked(processCliStream).mockReset();
    stubStream();
  });

  it("streams with the session's settings and returns the new messages", async () => {
    vi.mocked(processCliStream).mockResolvedValue({ text: "hi" } as never);

    const tools = { t: {} } as never;
    const turn = await runModelTurn({
      model,
      messages: [{ role: "user", content: "yo" }],
      tools,
      erroredToolCallIds: new Set(),
      instructions: "be brief",
    });

    expect(vi.mocked(streamText).mock.calls[0]?.[0]).toStrictEqual(
      expect.objectContaining({
        tools,
        instructions: "be brief",
        maxOutputTokens: undefined,
      }),
    );
    expect(turn.responseMessages).toStrictEqual(reply);
    expect(turn.stepUsages).toHaveLength(1);
    expect(turn.stepTimings).toStrictEqual([{}]);
    expect(turn.lastUsage).toStrictEqual(turn.stepUsages[0]);
  });

  it("sends no tools when there are none, and keeps the previous usage", async () => {
    vi.mocked(streamText).mockReturnValue({
      responseMessages: Promise.resolve([]),
    } as never);
    vi.mocked(processCliStream).mockResolvedValue({ text: "" } as never);

    const prevUsage = { inputTokens: 1, outputTokens: 1, totalTokens: 2 };
    const turn = await runModelTurn({
      model,
      messages: [],
      tools: {},
      erroredToolCallIds: new Set(),
      prevUsage,
      maxOutputTokens: 100,
    });

    expect(vi.mocked(streamText).mock.calls[0]?.[0]).toStrictEqual(
      expect.objectContaining({ tools: undefined, maxOutputTokens: 100 }),
    );
    expect(turn.lastUsage).toBe(prevUsage);
  });

  it.each([
    ["local", undefined, LOCAL_MAX_TOKENS],
    ["local", 32768, 16384],
    ["anthropic", undefined, undefined],
    ["openrouter", undefined, DEFAULT_MAX_TOKENS],
    [undefined, undefined, undefined],
  ] as const)(
    "defaults the cap for provider %s with context %s",
    async (provider, contextLength, cap) => {
      vi.mocked(processCliStream).mockResolvedValue({ text: "" } as never);

      await runModelTurn({
        model,
        messages: [],
        tools: {},
        erroredToolCallIds: new Set(),
        provider,
        contextLength,
      });

      expect(vi.mocked(streamText).mock.calls[0]?.[0]).toStrictEqual(
        expect.objectContaining({ maxOutputTokens: cap }),
      );
    },
  );

  it("lets an explicit cap override the local default", async () => {
    vi.mocked(processCliStream).mockResolvedValue({ text: "" } as never);

    await runModelTurn({
      model,
      messages: [],
      tools: {},
      erroredToolCallIds: new Set(),
      provider: "local",
      maxOutputTokens: 500,
    });

    expect(vi.mocked(streamText).mock.calls[0]?.[0]).toStrictEqual(
      expect.objectContaining({ maxOutputTokens: 500 }),
    );
  });

  it("returns no messages after a stream error", async () => {
    vi.mocked(processCliStream).mockResolvedValue({
      text: "",
      error: "boom",
    } as never);

    const turn = await runModelTurn({
      model,
      messages: [],
      tools: {},
      erroredToolCallIds: new Set(),
    });

    expect(turn.responseMessages).toStrictEqual([]);
    expect(turn.turnResult.error).toBe("boom");
  });
});

describe("defaultMaxOutputTokens", () => {
  it.each([
    [262144, LOCAL_MAX_TOKENS],
    [65536, 32768],
    [4096, 2048],
    [1, 1],
    [0, LOCAL_MAX_TOKENS],
    [undefined, LOCAL_MAX_TOKENS],
  ])("with a local context of %s", (contextLength, cap) => {
    expect(defaultMaxOutputTokens("local", contextLength)).toBe(cap);
  });

  it("ignores the context length for a hosted provider", () => {
    expect(defaultMaxOutputTokens("openrouter", 4096)).toBe(DEFAULT_MAX_TOKENS);
    expect(defaultMaxOutputTokens("anthropic", 4096)).toBeUndefined();
  });

  it("leaves the cap to the model on direct APIs", () => {
    expect(
      (
        ["anthropic", "claude-code", "codex-code", "google", "openai"] as const
      ).map((provider) => defaultMaxOutputTokens(provider)),
    ).toStrictEqual(Array(5).fill(undefined));
  });

  it("keeps the lower cap where the cap reserves credit", () => {
    expect(defaultMaxOutputTokens("openrouter")).toBe(DEFAULT_MAX_TOKENS);
    expect(defaultMaxOutputTokens("vercel")).toBe(DEFAULT_MAX_TOKENS);
    expect(defaultMaxOutputTokens("local")).toBeGreaterThan(DEFAULT_MAX_TOKENS);
  });
});
