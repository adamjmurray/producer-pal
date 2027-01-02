// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import { runModelTurn } from "#evals/chat/shared/model-turn.ts";
import { createAgentCliSession } from "#evals/chat/agent-cli/agent-cli-session.ts";
import { createMcpTools } from "#evals/chat/mcp.ts";
import { localContextLength } from "#evals/shared/local-context/local-context-length.ts";
import { createEvalSession } from "../eval-session.ts";

vi.mock(import("#evals/chat/provider.ts"), () => ({
  createProviderModel: vi.fn(() => ({}) as never),
}));
vi.mock(import("#evals/chat/mcp.ts"), () => ({
  createMcpTools: vi.fn(async () => ({
    tools: {},
    mcpClient: { close: vi.fn() },
    erroredToolCallIds: new Set<string>(),
  })) as never,
  connectMcp: vi.fn(),
}));
vi.mock(import("#evals/chat/agent-cli/agent-cli-session.ts"), () => ({
  createAgentCliSession: vi.fn(async () => ({})) as never,
}));
vi.mock(import("#evals/chat/shared/model-turn.ts"), () => ({
  runModelTurn: vi.fn(async () => ({
    turnResult: { text: "", toolCalls: [] },
    stepUsages: [],
    stepTimings: [],
    lastUsage: undefined,
    responseMessages: [],
  })) as never,
}));
vi.mock(import("#evals/shared/local-context/local-context-length.ts"), () => ({
  localContextLength: vi.fn(async () => undefined),
}));
vi.mock(import("../helpers/turn-logging.ts"), () => ({
  logTurnStart: vi.fn(),
}));

/**
 * Run one turn and return the providerOptions the model call got.
 *
 * @param thinking - Thinking level for the session, if any
 * @returns The providerOptions passed to the model turn
 */
async function providerOptionsFor(
  thinking?: string,
): Promise<Record<string, unknown> | undefined> {
  const session = await createEvalSession({
    provider: "openai",
    model: "gpt-6.1-sol",
    ...(thinking != null ? { thinking } : {}),
  });

  await session.sendMessage("hi", 1);

  return vi.mocked(runModelTurn).mock.calls.at(-1)?.[0].providerOptions as
    | Record<string, unknown>
    | undefined;
}

describe("createEvalSession thinking", () => {
  beforeEach(() => {
    vi.mocked(runModelTurn).mockClear();
  });

  it("sends the provider's reasoning options for the level", async () => {
    expect(await providerOptionsFor("high")).toStrictEqual({
      openai: { reasoningEffort: "high" },
    });
  });

  it("sends no provider options when no level was set", async () => {
    expect(await providerOptionsFor()).toBeUndefined();
  });
});

describe("createEvalSession output cap", () => {
  beforeEach(() => {
    vi.mocked(runModelTurn).mockClear();
  });

  it("passes the cap and provider to the model turn", async () => {
    const session = await createEvalSession({
      provider: "local",
      model: "m",
      outputTokens: 4096,
    });

    await session.sendMessage("hi", 1);

    expect(vi.mocked(runModelTurn).mock.calls.at(-1)?.[0]).toStrictEqual(
      expect.objectContaining({ maxOutputTokens: 4096, provider: "local" }),
    );
  });

  it("leaves the cap unset so the provider default applies", async () => {
    const session = await createEvalSession({ provider: "local", model: "m" });

    await session.sendMessage("hi", 1);

    expect(
      vi.mocked(runModelTurn).mock.calls.at(-1)?.[0].maxOutputTokens,
    ).toBeUndefined();
  });

  it("bounds the local default cap by the model's context length", async () => {
    vi.mocked(localContextLength).mockResolvedValueOnce(32768);

    const session = await createEvalSession({ provider: "local", model: "m" });

    await session.sendMessage("hi", 1);

    expect(localContextLength).toHaveBeenLastCalledWith(
      "local",
      "m",
      undefined,
    );
    expect(vi.mocked(runModelTurn).mock.calls.at(-1)?.[0]).toStrictEqual(
      expect.objectContaining({ contextLength: 32768 }),
    );
  });
});

describe("createEvalSession tool server", () => {
  it("connects through the given MCP url", async () => {
    await createEvalSession({
      provider: "local",
      model: "m",
      mcpUrl: "http://127.0.0.1:5555/mcp",
    });

    expect(createMcpTools).toHaveBeenLastCalledWith(
      "http://127.0.0.1:5555/mcp",
      undefined,
    );
  });

  it("turns sample audio on when asked", async () => {
    await createEvalSession({
      provider: "local",
      model: "m",
      sampleAudio: true,
    });

    expect(createMcpTools).toHaveBeenLastCalledWith(undefined, true);
  });

  it("turns sample audio on for an agent CLI", async () => {
    await createEvalSession({
      provider: "codex-code",
      model: "m",
      sampleAudio: true,
    });

    expect(
      vi.mocked(createAgentCliSession).mock.calls.at(-1)?.[1],
    ).toStrictEqual(expect.objectContaining({ sampleAudio: true }));
  });
});
