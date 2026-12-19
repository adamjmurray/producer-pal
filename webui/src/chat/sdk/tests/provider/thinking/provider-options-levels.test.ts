// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { modelThinkingLevels } from "#webui/chat/sdk/provider/model-thinking-levels";
import { buildProviderOptions } from "#webui/chat/sdk/provider/provider-options";
import { CUSTOM_THINKING } from "#webui/chat/sdk/provider/thinking-levels";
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
      "mistral",
      "Max",
      "mistral-5-flash",
      { mistral: { reasoningEffort: "max" } },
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
    ["custom", "Low", "my-model", { custom: { reasoningEffort: "low" } }],
    [
      "openrouter",
      "Max",
      "x/y",
      { openrouter: { reasoning: { effort: "xhigh" } } },
    ],
  ])("%s %s on %s", (provider, level, model, options) => {
    expect(buildProviderOptions(provider, level, model)).toStrictEqual(options);
  });

  // Off, Minimal, Extra high and Max map to a level Custom doesn't take.
  it.each(["Off", "Minimal", "Extra high", "Max", "Legacy"])(
    "sends nothing to Custom for %s",
    (level) => {
      expect(buildProviderOptions("custom", level, "my-model")).toBeUndefined();
    },
  );

  it("sends nothing to Custom for Off or Max, whatever levels array it gets", () => {
    const copy = [...CUSTOM_THINKING];

    for (const level of ["Off", "Max"]) {
      expect(
        buildProviderOptions("custom", level, "my-model", copy),
      ).toBeUndefined();
    }
  });
});

// What each level reaches the wire as for OpenAI ids: [offered, Off, Minimal,
// Max], each send as `reasoningEffort`, or undefined for nothing at all.
// Dated snapshots take their base model's table entry; ids the table doesn't
// list are guessed from the id. Only some GPT-6 ids take "none"; the others
// 400, and nothing before GPT-6 does.
describe("buildProviderOptions for OpenAI ids", () => {
  const LOW_TO_XHIGH = ["low", "medium", "high", "xhigh"];
  const LOW_TO_MAX = [...LOW_TO_XHIGH, "max"];

  it.each<[string, string[], string | undefined, string, string]>([
    // In the table, by date suffix: gpt-5.2 takes "none".
    ["gpt-5.2-2025-12-11", ["off", ...LOW_TO_XHIGH], "none", "low", "xhigh"],
    // gpt-5 takes minimal as its lowest.
    [
      "gpt-5-2025-08-07",
      ["minimal", "low", "medium", "high"],
      "minimal",
      "minimal",
      "high",
    ],
    // Not in the table.
    ["gpt-5.7", LOW_TO_XHIGH, undefined, "low", "xhigh"],
    ["gpt-5.1-codex-max", LOW_TO_XHIGH, undefined, "low", "xhigh"],
    ["o3-pro", ["low", "medium", "high"], undefined, "low", "high"],
    ["gpt-6.3-astra", LOW_TO_MAX, "low", "low", "max"],
    ["gpt-6.3-astra-2026-09-01", LOW_TO_MAX, "low", "low", "max"],
    ["gpt-6-luna-2026-09-01", ["off", ...LOW_TO_MAX], "none", "low", "max"],
  ])("%s", (model, offered, off, minimal, max) => {
    expect(modelThinkingLevels("openai", model)).toStrictEqual(offered);

    const direct = (level: string) =>
      buildProviderOptions("openai", level, model)?.openai;

    expect(direct("Off")).toStrictEqual(
      off == null
        ? undefined
        : { reasoningEffort: off, reasoningSummary: null },
    );
    expect(direct("Minimal")).toStrictEqual({
      reasoningEffort: minimal,
      reasoningSummary: "auto",
    });
    expect(direct("Max")).toStrictEqual({
      reasoningEffort: max,
      reasoningSummary: "auto",
    });
  });

  it("sends the same through the gateway, without the summary override", () => {
    const gateway = (level: string) =>
      buildProviderOptions("vercel", level, "openai/gpt-6.3-astra")?.openai;

    expect(gateway("Off")).toStrictEqual({ reasoningEffort: "low" });
    expect(gateway("Minimal")).toStrictEqual({
      reasoningEffort: "low",
      reasoningSummary: "auto",
    });
    expect(gateway("Max")).toStrictEqual({
      reasoningEffort: "max",
      reasoningSummary: "auto",
    });
    expect(
      buildProviderOptions("vercel", "Off", "openai/gpt-5.7")?.openai,
    ).toBeUndefined();
  });
});

describe("buildProviderOptions with no levels", () => {
  it("sends nothing for Off to an OpenAI model that doesn't reason", () => {
    expect(
      buildProviderOptions("openai", "Off", "gpt-5-chat-latest"),
    ).toBeUndefined();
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
