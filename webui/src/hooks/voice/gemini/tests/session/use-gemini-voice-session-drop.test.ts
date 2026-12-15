// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from "@testing-library/preact";
import { describe, expect, it, vi } from "vitest";

// The drop report is a callback the resumable session owns; hold it here so a
// test can fire it at a chosen moment.
const h = vi.hoisted(() => {
  const state: { onDrop: ((message: string) => void) | null } = {
    onDrop: null,
  };
  const session = { close: vi.fn(), sendRealtimeInput: vi.fn() };

  class FakeMic {
    setMuted = vi.fn();
    stop = vi.fn(async () => {});
    start = vi.fn(async () => ({}));
  }

  class FakePlayer {
    setVolume = vi.fn();
    resume = vi.fn(async () => {});
    close = vi.fn(async () => {});
    flush = vi.fn();
  }

  return { state, session, FakeMic, FakePlayer };
});

vi.mock(import("#webui/hooks/voice/gemini/gemini-resumable-session"), () => ({
  openResumableGeminiSession: vi.fn(async (ctx) => {
    h.state.onDrop = ctx.onDrop;
    ctx.onSession(h.session as never);

    return h.session as never;
  }),
}));
vi.mock(import("#webui/hooks/voice/gemini/gemini-client"), async (orig) => ({
  ...(await orig()),
  createGenAIClient: vi.fn(() => ({}) as never),
}));
vi.mock(import("#webui/hooks/voice/gemini/gemini-mic-capture"), () => ({
  GeminiMicCapture: h.FakeMic as never,
}));
vi.mock(import("#webui/hooks/voice/gemini/gemini-pcm-player"), () => ({
  GeminiPcmPlayer: h.FakePlayer as never,
}));
vi.mock(import("#webui/hooks/voice/gemini/gemini-mcp-tools"), () => ({
  createGeminiMcpTools: vi.fn(async () => ({
    functionDeclarations: [],
    executeTool: vi.fn(),
    mcpClient: { close: vi.fn(async () => {}) },
  })) as never,
}));
vi.mock(import("#webui/hooks/voice/gemini/gemini-voice-token"), () => ({
  fetchGeminiToken: vi.fn(async () => ({ value: "k", ephemeral: false })),
}));

import { useGeminiVoiceSession } from "#webui/hooks/voice/gemini/use-gemini-voice-session";

const PARAMS = {
  mcpUrl: "http://localhost:3350/mcp",
  voiceTokenUrl: "http://localhost:3350/gemini-voice-token",
  geminiKey: "key",
  model: "gemini-3.8-live",
};

/**
 * Connect the hook, then let the resumable session report a drop.
 * @param stopFirst - Whether the user stops the session before the report
 * @returns The hook's result handle
 */
async function connectThenDrop(stopFirst: boolean) {
  const { result } = renderHook(() => useGeminiVoiceSession(PARAMS));

  await act(async () => {
    await result.current.connect();
  });

  if (stopFirst) {
    await act(async () => {
      await result.current.disconnect();
    });
  }

  await act(async () => {
    h.state.onDrop?.("Lost for good.");
    await new Promise((r) => setTimeout(r, 0));
  });

  return result;
}

describe("useGeminiVoiceSession drop report", () => {
  it("shows the drop as an error while the session is live", async () => {
    const result = await connectThenDrop(false);

    expect(result.current.status).toBe("error");
    expect(result.current.error).toBe("Lost for good.");
  });

  it("ignores a drop reported after the user stopped", async () => {
    const result = await connectThenDrop(true);

    expect(result.current.status).toBe("idle");
    expect(result.current.error).toBeNull();
  });
});
