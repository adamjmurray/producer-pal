// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { type ChatClientConfig } from "#webui/chat/sdk/types";
import { modelName } from "#webui/chat/sdk/provider/local-model/track-context-length";

describe("modelName", () => {
  it("names a gateway model by its id", () => {
    expect(modelName("anthropic/claude-sonnet-5")).toBe(
      "anthropic/claude-sonnet-5",
    );
  });

  it("names a model object by its provider and id", () => {
    const model = {
      provider: "lmstudio.chat",
      modelId: "qwen3",
    } as ChatClientConfig["model"];

    expect(modelName(model)).toBe("lmstudio.chat/qwen3");
  });
});
