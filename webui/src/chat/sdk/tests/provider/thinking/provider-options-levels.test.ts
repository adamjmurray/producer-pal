// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { buildProviderOptions } from "#webui/chat/sdk/provider/provider-options";
import { type Provider } from "#webui/types/settings";

// Each level reaches the wire in the provider's own spelling, fitted to the
// model (see model-thinking-levels).
describe("buildProviderOptions with every level", () => {
  it.each<[Provider, string, string, unknown]>([
    [
      "anthropic",
      "Extra high",
      "claude-opus-5-5",
      { anthropic: { thinking: { type: "adaptive" }, effort: "xhigh" } },
    ],
    [
      "anthropic",
      "Minimal",
      "claude-opus-5-5",
      { anthropic: { thinking: { type: "adaptive" }, effort: "low" } },
    ],
    [
      "openai",
      "Medium",
      "gpt-6.2-sol",
      { openai: { reasoningEffort: "medium", reasoningSummary: "auto" } },
    ],
    [
      "openai",
      "Minimal",
      "gpt-5",
      { openai: { reasoningEffort: "minimal", reasoningSummary: "auto" } },
    ],
    [
      "gemini",
      "Medium",
      "gemini-4-neon",
      {
        google: {
          thinkingConfig: { thinkingLevel: "medium", includeThoughts: true },
        },
      },
    ],
    [
      "gemini",
      "Medium",
      "gemini-2.5-flash",
      {
        google: {
          thinkingConfig: { thinkingBudget: 4096, includeThoughts: true },
        },
      },
    ],
    [
      "mistral",
      "Off",
      "mistral-medium-latest",
      { mistral: { reasoningEffort: "none" } },
    ],
    [
      "mistral",
      "Medium",
      "mistral-medium-latest",
      { mistral: { reasoningEffort: "high" } },
    ],
    [
      "lmstudio",
      "Minimal",
      "qwen/qwen3.8-27b",
      { lmstudio: { reasoningEffort: "minimal" } },
    ],
    [
      "lmstudio",
      "Max",
      "qwen/qwen3.8-27b",
      { lmstudio: { reasoningEffort: "xhigh" } },
    ],
    ["ollama", "Minimal", "qwen3.8", { ollama: { reasoningEffort: "low" } }],
    [
      "ollama",
      "Extra high",
      "qwen3.8",
      { ollama: { reasoningEffort: "high" } },
    ],
    ["custom", "High", "my-model", { custom: { reasoningEffort: "high" } }],
    [
      "openrouter",
      "Max",
      "x/y",
      { openrouter: { reasoning: { effort: "xhigh" } } },
    ],
  ])("%s %s on %s", (provider, level, model, options) => {
    expect(buildProviderOptions(provider, level, model)).toStrictEqual(options);
  });

  it("sends nothing to a model with no thinking setting", () => {
    expect(
      buildProviderOptions("custom", "Default", "my-model"),
    ).toBeUndefined();
    expect(
      buildProviderOptions("mistral", "High", "codestral-latest"),
    ).toBeUndefined();
  });
});
