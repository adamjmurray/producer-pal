// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock(import("ai"), async (importOriginal) => {
  const actual = await importOriginal();

  return { ...actual, streamText: vi.fn(), generateText: vi.fn() };
});

vi.mock(import("#webui/chat/sdk/mcp-tools"), () => ({
  createMcpTools: vi.fn().mockResolvedValue({ tools: {}, mcpClient: {} }),
}));

vi.mock(import("#webui/utils/mcp-url"), () => ({
  getMcpUrl: vi.fn(() => "http://localhost:3000/mcp"),
}));

import {
  createConfig,
  sendWithParts,
} from "#webui/chat/sdk/tests/client-test-helpers";

describe("the user turn and message creation time", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("is stamped on the user message and the assistant message as they are created", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(1000);

    const last = await sendWithParts([
      { type: "start-step" },
      { type: "text-delta", text: "Hi" },
      { type: "finish-step", finishReason: "stop" },
      { type: "finish", finishReason: "stop" },
    ]);

    expect(last.map((m) => m.createdAt)).toStrictEqual([1000, 1000]);
  });

  it("adds user message and yields initial history", async () => {
    const last = await sendWithParts([]);

    expect(last).toStrictEqual([
      { role: "user", content: "Hello", createdAt: expect.any(Number) },
    ]);
  });

  it("records attached images on the user turn", async () => {
    const images = [{ mediaType: "image/png", data: "AAA" }];
    const last = await sendWithParts([], createConfig(), {
      text: "match this",
      images,
    });

    expect(last).toStrictEqual([
      {
        role: "user",
        content: "match this",
        images,
        createdAt: expect.any(Number),
      },
    ]);
  });
});
