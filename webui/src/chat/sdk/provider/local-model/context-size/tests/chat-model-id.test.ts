// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { chatModelId } from "#webui/chat/sdk/provider/local-model/context-size/chat-model-id";

describe("chatModelId", () => {
  it("chats with the copy for an Ollama model that has a size", () => {
    expect(chatModelId("ollama", "qwen3:30b", { "qwen3:30b": 65536 })).toBe(
      "qwen3-ctx65536:30b",
    );
  });

  it("uses the model as it is without a size for it", () => {
    expect(chatModelId("ollama", "qwen3:30b", { other: 8192 })).toBe(
      "qwen3:30b",
    );
    expect(chatModelId("ollama", "qwen3:30b", undefined)).toBe("qwen3:30b");
  });

  it("leaves LM Studio's id alone: its size is loaded on the server", () => {
    expect(chatModelId("lmstudio", "qwen3", { qwen3: 65536 })).toBe("qwen3");
  });

  it("leaves a cloud provider alone", () => {
    expect(chatModelId("openai", "gpt-6", { "gpt-6": 1 })).toBe("gpt-6");
  });
});
