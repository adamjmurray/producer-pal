// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  resetConfig,
  setConfig,
  useScratchConfig,
} from "#evals/shared/config.ts";
import {
  readSavedConversation,
  type SavedConversation,
  writeSavedConversation,
} from "#evals/conversations/saved-conversation.ts";
import { resumeConversation, withTrialConfig } from "../resume-conversation.ts";

vi.mock(import("#evals/shared/config.ts"), () => ({
  resetConfig: vi.fn(),
  setConfig: vi.fn(),
  useScratchConfig: vi.fn(),
}));
vi.mock(import("#evals/conversations/saved-conversation.ts"), () => ({
  readSavedConversation: vi.fn(),
  writeSavedConversation: vi.fn(),
}));

const SAVED: SavedConversation = {
  version: 1,
  provider: "local",
  model: "unsloth/qwen",
  baseUrl: "http://127.0.0.1:8888/v1",
  instructions: "be brief",
  thinking: "high",
  outputTokens: 1000,
  config: { notation: "stark" },
  messages: [{ role: "user", content: "hi" }],
};

describe("resumeConversation", () => {
  beforeEach(() => {
    vi.mocked(readSavedConversation).mockResolvedValue(SAVED);
  });

  it("fills in the flags the trial recorded", async () => {
    const flags = {};

    await resumeConversation("c.json", flags);

    expect(flags).toStrictEqual({
      model: "local/unsloth/qwen",
      baseUrl: "http://127.0.0.1:8888/v1",
      instructions: "be brief",
      thinking: "high",
      outputTokens: 1000,
    });
  });

  it("keeps the flags that were given", async () => {
    const flags = { model: "local/other", thinking: "low" as const };

    await resumeConversation("c.json", flags);

    expect(flags).toStrictEqual(
      expect.objectContaining({ model: "local/other", thinking: "low" }),
    );
  });
});

describe("withTrialConfig", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("runs on the trial's config in a scratch folder, saving each turn", async () => {
    await withTrialConfig("c.json", SAVED, async (resume) => {
      expect(resume.messages).toBe(SAVED.messages);
      await resume.save([
        ...SAVED.messages,
        { role: "assistant", content: "yo" },
      ]);
    });

    expect(setConfig).toHaveBeenCalledWith({ notation: "stark" });
    expect(useScratchConfig).toHaveBeenCalledOnce();
    expect(writeSavedConversation).toHaveBeenCalledWith("c.json", {
      ...SAVED,
      messages: [...SAVED.messages, { role: "assistant", content: "yo" }],
    });
    expect(resetConfig).toHaveBeenCalledOnce();
  });

  it("resets the server when the chat fails", async () => {
    await expect(
      withTrialConfig("c.json", SAVED, () => Promise.reject(new Error("boom"))),
    ).rejects.toThrow("boom");

    expect(resetConfig).toHaveBeenCalledOnce();
  });

  it("resets the server when the scratch folder is refused", async () => {
    vi.mocked(useScratchConfig).mockRejectedValueOnce(new Error("too old"));
    const chat = vi.fn();

    await expect(withTrialConfig("c.json", SAVED, chat)).rejects.toThrow(
      "too old",
    );

    expect(chat).not.toHaveBeenCalled();
    expect(resetConfig).toHaveBeenCalledOnce();
  });

  it("runs the same reset on Ctrl-C", async () => {
    await withTrialConfig("c.json", SAVED, async () => {});

    const onInterrupt = vi.mocked(useScratchConfig).mock.calls[0]?.[0];

    vi.mocked(resetConfig).mockClear();
    await onInterrupt?.();

    expect(resetConfig).toHaveBeenCalledWith({ keepProjectContext: true });
  });

  it("leaves the open Set's project context as it found it", async () => {
    const withContext: SavedConversation = {
      ...SAVED,
      config: { notation: "stark", projectContext: "trial notes" },
    };

    await withTrialConfig("c.json", withContext, async () => {});

    expect(setConfig).toHaveBeenCalledWith({ notation: "stark" });
    expect(resetConfig).toHaveBeenCalledWith({ keepProjectContext: true });
  });
});
