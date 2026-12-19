// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { getAnthropicLanguageModelEntry } from "@ai-sdk/anthropic/internal";
import { getGoogleLanguageModelEntry } from "@ai-sdk/google/internal";
import { mistralModelCapabilities } from "@ai-sdk/mistral";
import { openaiModelCatalog } from "@ai-sdk/openai/internal";
import {
  getGeminiOffThinkingConfig,
  getThinkingOffType,
  unlistedOpenAILevels,
} from "#webui/chat/sdk/provider/thinking-effort";
import {
  CUSTOM_THINKING,
  THINKING_SCALE,
  type ThinkingScaleEffort,
} from "#webui/chat/sdk/provider/thinking-levels";
import { isRealtimeSelection } from "#webui/lib/constants/models";
import { type Provider } from "#webui/types/settings";

// What each provider takes when it can't say per model. OpenRouter maps any
// of its levels to the model; a model no table knows gets the provider's full
// set, and its error names the right ones.
const OPENAI_LIKE: readonly ThinkingScaleEffort[] = [
  "off",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
];
const ANTHROPIC_ALL: readonly ThinkingScaleEffort[] = [
  "off",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
];

/** Ollama says only whether a model thinks, not which levels it takes. */
export const OLLAMA_THINKING: readonly ThinkingScaleEffort[] = [
  "off",
  "low",
  "medium",
  "high",
];
/** OpenAI Realtime's levels (voice). */
export const REALTIME_THINKING: readonly ThinkingScaleEffort[] = [
  "minimal",
  "low",
  "medium",
  "high",
];
// Gemini without a level table (2.5, unknown ids) takes a token budget.
const GEMINI_BUDGET: readonly ThinkingScaleEffort[] = [
  "low",
  "medium",
  "high",
  "max",
];

/**
 * The thinking levels a model accepts, weakest first. Empty means it has no
 * thinking setting, so only Default applies.
 * @param provider - Chat provider
 * @param model - Model id (`provider/model` on Vercel)
 * @param localLevels - A local server's levels for the model, when it said
 * @returns The levels
 */
export function modelThinkingLevels(
  provider: Provider,
  model: string,
  localLevels?: readonly ThinkingScaleEffort[],
): readonly ThinkingScaleEffort[] {
  // Voice: OpenAI Realtime takes these; Gemini Live has no thinking setting.
  if (isRealtimeSelection(provider, model)) {
    return provider === "openai" ? REALTIME_THINKING : [];
  }

  switch (provider) {
    case "anthropic":
      return anthropicLevels(model);
    case "openai":
      return openaiLevels(model);
    case "gemini":
      return geminiLevels(model);
    case "mistral":
      return mistralLevels(model);
    case "vercel":
      return gatewayLevels(model);
    case "lmstudio":
      return localLevels ?? OPENAI_LIKE;
    case "ollama":
      return localLevels ?? OLLAMA_THINKING;
    case "custom":
      return CUSTOM_THINKING;
    case "openrouter":
    case "unsloth":
      return OPENAI_LIKE;
    default:
      return [];
  }
}

/**
 * @param efforts - Levels as a provider spells them ("none" is Off)
 * @returns The ones on our scale, weakest first
 */
export function onScale(efforts: readonly string[]): ThinkingScaleEffort[] {
  const named = new Set(efforts.map((e) => (e === "none" ? "off" : e)));

  return THINKING_SCALE.filter((level) => named.has(level));
}

/**
 * The levels a Gemini model takes as `thinkingLevel`. The SDK lists levels for
 * Gemini 2.5 too but sends it a token budget, so go by its request format.
 * @param model - Gemini model id, without any gateway prefix
 * @returns The SDK's level names, or undefined for a budget model
 */
export function geminiLevelTable(model: string): readonly string[] | undefined {
  const entry = getGoogleLanguageModelEntry(model);

  return entry.requestConfig.language.thinkingFormat === "level"
    ? entry.capabilities.language.reasoning.efforts
    : undefined;
}

function anthropicLevels(model: string): readonly ThinkingScaleEffort[] {
  // The SDK's ids use dashes (`claude-opus-5-5`); the gateway uses dots.
  const entry = getAnthropicLanguageModelEntry(model.replaceAll(".", "-"));

  if (!entry.requestConfig.language.knownModel) {
    return ANTHROPIC_ALL;
  }

  const reasoning = entry.capabilities.language.reasoning;
  // Adaptive models the table lists no levels for (4.6) take these. Probed.
  const efforts = onScale(
    reasoning.efforts ??
      (reasoning.adaptive ? ["low", "medium", "high", "max"] : []),
  );

  // Off sends the model's own off type, when it has one.
  return getThinkingOffType(model) == null
    ? efforts
    : onScale(["off", ...efforts]);
}

function openaiLevels(model: string): readonly ThinkingScaleEffort[] {
  const entry = openaiCatalogEntry(model);

  if (entry == null) {
    return unlistedOpenAILevels(model);
  }

  const reasoning = entry.capabilities?.language?.reasoning;

  return reasoning?.support === true ? onScale(reasoning.efforts ?? []) : [];
}

/**
 * @param model - OpenAI model id, without any gateway prefix
 * @returns True if the SDK's table lists it, or the base model of a dated
 * snapshot (`gpt-5.2-2025-12-11`). Ids it doesn't are guessed from the id.
 */
export function isListedOpenAIModel(model: string): boolean {
  return openaiCatalogEntry(model) != null;
}

// A dated snapshot takes its base model's entry.
function openaiCatalogEntry(model: string): OpenAIEntry | undefined {
  const catalog = openaiModelCatalog as Record<string, OpenAIEntry | undefined>;

  return catalog[model] ?? catalog[model.replace(/-\d{4}-\d{2}-\d{2}$/, "")];
}

function geminiLevels(model: string): readonly ThinkingScaleEffort[] {
  const efforts = geminiLevelTable(model);

  if (efforts != null) {
    // The SDK lists minimal for Gemini 4 Argon and Carbon; the API refuses it
    // on every Gemini 4 (probed).
    return onScale(efforts).filter(
      (level) => level !== "minimal" || !model.startsWith("gemini-4"),
    );
  }

  // Gemini 1.x and 2.0 don't think.
  if (/^gemini-(1|2\.0)/.test(model)) {
    return [];
  }

  return getGeminiOffThinkingConfig(model) == null
    ? GEMINI_BUDGET
    : ["off", ...GEMINI_BUDGET];
}

// Probed: a level a model doesn't list is a 400. The SDK skips models Mistral
// leaves undocumented (Large 4), so those fall back to rules copied from its
// table.
function mistralLevels(model: string): readonly ThinkingScaleEffort[] {
  const reasoning =
    mistralModelCapabilities(model)?.endpoints.chat?.capabilities.reasoning;

  if (reasoning != null) {
    return reasoning.support === true ? onScale(reasoning.efforts) : [];
  }

  if (/^(codestral|ministral)/.test(model)) {
    return [];
  }

  return model.startsWith("mistral-large-4")
    ? ["low", "medium", "high"]
    : ["off", "high"];
}

function gatewayLevels(model: string): readonly ThinkingScaleEffort[] {
  const slash = model.indexOf("/");
  const upstream = model.slice(0, slash);
  const upstreamModel = model.slice(slash + 1);

  switch (upstream) {
    case "anthropic":
      return anthropicLevels(upstreamModel);
    case "openai":
      return openaiLevels(upstreamModel);
    case "google":
      return geminiLevels(upstreamModel);
    default:
      // The gateway forwards only these three upstreams' thinking options.
      return [];
  }
}

interface OpenAIEntry {
  capabilities?: {
    language?: { reasoning?: { support?: unknown; efforts?: string[] } };
  };
}
