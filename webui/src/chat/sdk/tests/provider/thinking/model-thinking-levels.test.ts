// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  modelThinkingLevels,
  onScale,
} from "#webui/chat/sdk/provider/model-thinking-levels";
import { type Provider } from "#webui/types/settings";

const ALL = ["off", "minimal", "low", "medium", "high", "xhigh"];
const CLAUDE = ["low", "medium", "high", "xhigh", "max"];

describe("modelThinkingLevels", () => {
  it.each<[Provider, string, string[]]>([
    // Anthropic: Off only where the model can stop thinking.
    ["anthropic", "claude-opus-5-5", CLAUDE],
    ["anthropic", "claude-haiku-5-5", ["off", ...CLAUDE]],
    ["anthropic", "claude-sonnet-4-6", ["off", "low", "medium", "high", "max"]],
    ["anthropic", "claude-next-9", ["off", ...CLAUDE]],
    // OpenAI: per model; "none" is Off.
    ["openai", "gpt-6.2-sol", CLAUDE],
    ["openai", "gpt-6-luna", ["off", ...CLAUDE]],
    ["openai", "gpt-5", ["minimal", "low", "medium", "high"]],
    ["openai", "gpt-4o", []],
    ["openai", "o3-mini", ["low", "medium", "high"]],
    ["openai", "gpt-realtime-2.1", ["minimal", "low", "medium", "high"]],
    // Gemini: levels where the SDK lists them, else a budget.
    ["gemini", "gemini-4-neon", ["low", "medium", "high", "xhigh"]],
    ["gemini", "gemini-4-carbon", ["low", "medium", "high"]],
    ["gemini", "gemini-3.6-flash", ["minimal", "low", "medium", "high"]],
    ["gemini", "gemini-2.5-flash", ["off", "low", "medium", "high", "max"]],
    ["gemini", "gemini-2.5-pro", ["low", "medium", "high", "max"]],
    ["gemini", "gemini-2.0-flash", []],
    ["gemini", "gemini-4-live", []],
    ["mistral", "mistral-medium-latest", ["off", "high"]],
    ["mistral", "mistral-large-4", ["low", "medium", "high"]],
    ["mistral", "codestral-latest", []],
    // Vercel: the upstream's own levels; other upstreams get none.
    ["vercel", "anthropic/claude-opus-5.5", CLAUDE],
    ["vercel", "google/gemini-4-carbon", ["low", "medium", "high"]],
    ["vercel", "xai/grok-5", []],
    ["openrouter", "anything/at-all", ALL],
    ["custom", "my-model", ALL],
    ["lmstudio", "qwen/qwen3.8-27b", ALL],
    ["ollama", "qwen3.8", ["off", "low", "medium", "high"]],
  ])("%s %s", (provider, model, levels) => {
    expect(modelThinkingLevels(provider, model)).toStrictEqual(levels);
  });

  it("takes a local server's own levels when it said", () => {
    expect(modelThinkingLevels("lmstudio", "gemma", ["off"])).toStrictEqual([
      "off",
    ]);
  });
});

describe("onScale", () => {
  it("reads none as Off, orders by strength and drops other names", () => {
    expect(onScale(["xhigh", "on", "none", "low"])).toStrictEqual([
      "off",
      "low",
      "xhigh",
    ]);
  });
});
