// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type ModelMessage } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getLiveApiEnabled,
  resetConfig,
  resetOnInterrupt,
  setConfig,
  useScratchConfig,
} from "#evals/shared/config.ts";
import {
  readSavedConversation,
  type SavedConversation,
  writeSavedConversation,
} from "#evals/conversations/saved-conversation.ts";
import { resumeConversation, withTrialConfig } from "../resume-conversation.ts";
import { startResumeToolOverrides } from "../resume-tool-overrides.ts";

vi.mock(import("#evals/shared/config.ts"), () => ({
  getLiveApiEnabled: vi.fn(),
  resetConfig: vi.fn(),
  resetOnInterrupt: vi.fn(),
  setConfig: vi.fn(),
  useScratchConfig: vi.fn(),
}));
vi.mock(import("../resume-tool-overrides.ts"), () => ({
  startResumeToolOverrides: vi.fn(),
}));
vi.mock(import("#evals/conversations/saved-conversation.ts"), () => ({
  readSavedConversation: vi.fn(),
  writeSavedConversation: vi.fn(),
}));

const MESSAGES: ModelMessage[] = [{ role: "user", content: "hi" }];

const SAVED: SavedConversation = {
  version: 1,
  provider: "local",
  model: "unsloth/qwen",
  baseUrl: "http://127.0.0.1:8888/v1",
  instructions: "be brief",
  thinking: "high",
  outputTokens: 1000,
  config: { notation: "stark" },
  messages: MESSAGES,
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

  it("fills in no thinking or output cap for an agent-CLI session", async () => {
    vi.mocked(readSavedConversation).mockResolvedValue({
      version: 1,
      provider: "codex-code",
      model: "sol",
      thinking: "high",
      config: {},
      agentSession: { sessionId: "abc", sessionDir: "/tmp/x" },
    });
    const flags = {};

    await resumeConversation("c.json", flags);

    expect(flags).toHaveProperty("model", "codex-code/sol");
    expect(flags).not.toHaveProperty("thinking");
    expect(flags).not.toHaveProperty("outputTokens");
  });
});

describe("withTrialConfig", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getLiveApiEnabled).mockResolvedValue(false);
    vi.mocked(startResumeToolOverrides).mockResolvedValue(null);
  });

  it("runs on the trial's config in a scratch folder, saving each turn", async () => {
    await withTrialConfig("c.json", SAVED, async (resume) => {
      expect(resume.messages).toBe(MESSAGES);
      await resume.save([...MESSAGES, { role: "assistant", content: "yo" }]);
    });

    expect(setConfig).toHaveBeenCalledWith({ notation: "stark" });
    expect(useScratchConfig).toHaveBeenCalledOnce();
    expect(writeSavedConversation).toHaveBeenCalledWith("c.json", {
      ...SAVED,
      messages: [...MESSAGES, { role: "assistant", content: "yo" }],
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

  it("runs the same reset on Ctrl-C, installed before any change", async () => {
    await withTrialConfig("c.json", SAVED, async () => {});

    const onInterrupt = vi.mocked(resetOnInterrupt).mock.calls[0]?.[0];

    expect(
      vi.mocked(resetOnInterrupt).mock.invocationCallOrder[0],
    ).toBeLessThan(vi.mocked(setConfig).mock.invocationCallOrder[0] as number);

    vi.mocked(resetConfig).mockClear();
    await onInterrupt?.();

    expect(resetConfig).toHaveBeenCalledWith({
      keepProjectContext: true,
      liveApiEnabled: false,
    });
  });

  it("leaves the open Set's project context as it found it", async () => {
    const withContext: SavedConversation = {
      ...SAVED,
      config: { notation: "stark", projectContext: "trial notes" },
    };

    await withTrialConfig("c.json", withContext, async () => {});

    expect(setConfig).toHaveBeenCalledWith({ notation: "stark" });
    expect(resetConfig).toHaveBeenCalledWith(
      expect.objectContaining({ keepProjectContext: true }),
    );
  });

  it.each([true, false])(
    "puts the user's Direct Live API setting (%s) back, whatever the trial set",
    async (userSetting) => {
      vi.mocked(getLiveApiEnabled).mockResolvedValue(userSetting);

      await withTrialConfig(
        "c.json",
        { ...SAVED, config: { liveApiEnabled: !userSetting } },
        async () => {},
      );

      expect(setConfig).toHaveBeenCalledWith({ liveApiEnabled: !userSetting });
      expect(resetConfig).toHaveBeenCalledWith({
        keepProjectContext: true,
        liveApiEnabled: userSetting,
      });
    },
  );

  it("reads the user's setting before changing anything", async () => {
    await withTrialConfig("c.json", SAVED, async () => {});

    expect(
      vi.mocked(getLiveApiEnabled).mock.invocationCallOrder[0],
    ).toBeLessThan(vi.mocked(setConfig).mock.invocationCallOrder[0] as number);
  });

  it("chats through the scenario's tool-override proxy, then closes it", async () => {
    const close = vi.fn(async () => {});

    vi.mocked(startResumeToolOverrides).mockResolvedValue({
      url: "http://127.0.0.1:5555/mcp",
      close,
    });

    let mcpUrl: string | undefined;

    await withTrialConfig("c.json", SAVED, async (resume) => {
      mcpUrl = resume.mcpUrl;
      expect(close).not.toHaveBeenCalled();
    });

    expect(mcpUrl).toBe("http://127.0.0.1:5555/mcp");
    expect(close).toHaveBeenCalledOnce();
  });

  it.each([undefined, true])(
    "keeps the trial's sample audio setting (%s)",
    async (sampleAudio) => {
      let resumed: boolean | undefined;

      await withTrialConfig(
        "c.json",
        { ...SAVED, ...(sampleAudio != null && { sampleAudio }) },
        async (resume) => {
          resumed = resume.sampleAudio;
        },
      );

      expect(resumed).toBe(sampleAudio);
    },
  );

  it("uses the real server when the scenario has no overrides", async () => {
    let mcpUrl: string | undefined = "unset";

    await withTrialConfig("c.json", SAVED, async (resume) => {
      mcpUrl = resume.mcpUrl;
    });

    expect(mcpUrl).toBeUndefined();
  });

  it("resets before closing the proxy, so a stuck close can't skip it", async () => {
    const close = vi.fn(async () => {});

    vi.mocked(startResumeToolOverrides).mockResolvedValue({
      url: "http://127.0.0.1:5555/mcp",
      close,
    });

    await withTrialConfig("c.json", SAVED, async () => {});

    expect(vi.mocked(resetConfig).mock.invocationCallOrder[0]).toBeLessThan(
      close.mock.invocationCallOrder[0] as number,
    );
  });

  it("still resets when the proxy won't close", async () => {
    vi.mocked(startResumeToolOverrides).mockResolvedValue({
      url: "http://127.0.0.1:5555/mcp",
      close: vi.fn().mockRejectedValue(new Error("stuck")),
    });

    await withTrialConfig("c.json", SAVED, async () => {});

    expect(resetConfig).toHaveBeenCalledOnce();
  });
});
