// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { type ProviderOptions } from "@ai-sdk/provider-utils";
import {
  geminiLevelTable,
  isListedOpenAIModel,
  modelThinkingLevels,
} from "#webui/chat/sdk/provider/model-thinking-levels";
import {
  buildAnthropicProviderOptions,
  getGeminiOffThinkingConfig,
  isOpenAIReasoningModel,
  mapThinkingToReasoningEffort,
  type ReasoningEffort,
  type ThinkingEffort,
} from "#webui/chat/sdk/provider/thinking-effort";
import {
  fitThinkingEffort,
  type ThinkingScaleEffort,
  toThinkingEffort,
} from "#webui/chat/sdk/provider/thinking-levels";
import { type Provider } from "#webui/types/settings";

/** Gemini token budgets, for models without a level table (2.5, unknown ids). */
const GEMINI_BUDGETS: Partial<Record<ThinkingEffort, number>> = {
  low: 2048,
  medium: 4096,
  high: 8192,
  max: 16384,
};

/**
 * Build provider-specific options for reasoning/thinking. The level is first
 * fitted to what the model accepts (see modelThinkingLevels), so a level a
 * model doesn't list can't become a 400.
 * @param provider - Provider identifier
 * @param thinking - Thinking setting from the UI ("Default", "High", ...)
 * @param model - Model identifier
 * @param localLevels - A local server's levels for the model, when it said
 * @returns Provider options object for streamText
 */
export function buildProviderOptions(
  provider: Provider,
  thinking: string,
  model: string,
  localLevels?: readonly ThinkingScaleEffort[],
): ProviderOptions | undefined {
  const asked = toThinkingEffort(thinking);

  // Decided here from the setting itself, not from the fitted level, so Off or
  // Max can never become Low or High on the wire.
  if (provider === "custom") {
    return buildCustomOptions(asked);
  }

  const effort = fitThinkingEffort(
    asked,
    modelThinkingLevels(provider, model, localLevels),
  );

  switch (provider) {
    case "anthropic":
      // The direct route leaves Off and `display` to its request rewrite
      // (provider-factories).
      return buildAnthropicProviderOptions(
        anthropicEffort(asked, effort),
        model,
        {
          explicitOff: false,
          summarized: false,
        },
      );
    case "openai":
      return buildOpenAIOptions(asked, effort, model, true);
    case "gemini":
      return buildGeminiOptions(asked, effort, model);
    case "vercel":
      return buildGatewayOptions(asked, effort, model);
    case "openrouter":
      // Default names no effort. `enabled` still turns reasoning on, which
      // models like Claude need to think (and to keep their replayed reasoning).
      return {
        openrouter: {
          reasoning:
            effort === "auto"
              ? { enabled: true }
              : { effort: toReasoningEffort(effort) },
        },
      };
    case "mistral":
    case "lmstudio":
    case "ollama":
    case "unsloth":
      // LM Studio takes any level: a model that can't reason, or can't stop,
      // ignores it. Ollama refuses one from a model that can't think, which
      // its request rewrite (ollama-thinking) takes back off.
      return effort === "auto"
        ? undefined
        : { [provider]: { reasoningEffort: toReasoningEffort(effort) } };
    default:
      return undefined;
  }
}

/**
 * Custom servers get Low, Medium and High as set; every other setting sends
 * nothing, as it has no level on the server's scale.
 * @param asked - The level the user picked
 * @returns Custom provider options or undefined
 */
function buildCustomOptions(
  asked: ThinkingEffort,
): ProviderOptions | undefined {
  return asked === "low" || asked === "medium" || asked === "high"
    ? { custom: { reasoningEffort: asked } }
    : undefined;
}

/**
 * Off on a Claude model that can't turn thinking off still goes in as Off:
 * buildAnthropicProviderOptions asks those for the least effort, with no
 * `thinking` field.
 * @param asked - The level the user picked
 * @param effort - The level fitted to the model
 * @returns The level to build Anthropic options from
 */
function anthropicEffort(
  asked: ThinkingEffort,
  effort: ThinkingEffort,
): ThinkingEffort {
  return asked === "off" ? "off" : effort;
}

/**
 * @param effort - A fitted level, not "auto"
 * @returns How OpenAI-style APIs spell it: Off is "none"
 */
function toReasoningEffort(effort: ThinkingEffort): ReasoningEffort {
  return effort === "off" || effort === "auto" ? "none" : effort;
}

/**
 * Build OpenAI-specific provider options for reasoning.
 * @param asked - The level the user picked, before fitting
 * @param effort - The level fitted to the model
 * @param model - Model identifier
 * @param direct - True on the direct OpenAI route (not via the gateway)
 * @returns OpenAI provider options or undefined
 */
function buildOpenAIOptions(
  asked: ThinkingEffort,
  effort: ThinkingEffort,
  model: string,
  direct = false,
): ProviderOptions | undefined {
  if (!isOpenAIReasoningModel(model)) {
    return undefined;
  }

  // An id the SDK's table doesn't list that has no "none" and falls below
  // GPT-6 gets no effort for Off: the model keeps its own default.
  if (
    asked === "off" &&
    effort !== "off" &&
    !isListedOpenAIModel(model) &&
    mapThinkingToReasoningEffort("off", model) == null
  ) {
    return undefined;
  }

  if (asked !== "off") {
    return {
      openai: {
        ...(effort === "auto"
          ? {}
          : { reasoningEffort: toReasoningEffort(effort) }),
        reasoningSummary: "auto",
      },
    };
  }

  if (effort === "auto") {
    return undefined;
  }

  // Off asks for no reasoning summaries, even on a model that can't stop
  // reasoning. The SDK adds `summary: "detailed"` whenever an effort is set;
  // null stops it. Not sent via the gateway, which forwards options untested.
  return {
    openai: {
      reasoningEffort: toReasoningEffort(effort),
      ...(direct ? { reasoningSummary: null } : {}),
    },
  };
}

/**
 * Build Gemini-specific provider options for thinking. Models with a level
 * table take `thinkingLevel`; the rest take a token budget. Off asks for no
 * thought summaries, even on a model that can't stop thinking.
 * @param asked - The level the user picked, before fitting
 * @param effort - The level fitted to the model
 * @param model - Gemini model id, without any gateway prefix
 * @returns Google provider options or undefined
 */
function buildGeminiOptions(
  asked: ThinkingEffort,
  effort: ThinkingEffort,
  model: string,
): ProviderOptions | undefined {
  if (effort === "off") {
    const thinkingConfig = getGeminiOffThinkingConfig(model);

    return thinkingConfig ? { google: { thinkingConfig } } : undefined;
  }

  const hasLevels = geminiLevelTable(model) != null;
  const budget = GEMINI_BUDGETS[effort];
  // Default sends no level or budget, so Gemini picks its own; only the
  // thought summaries are requested.
  const level =
    effort === "auto"
      ? {}
      : hasLevels
        ? { thinkingLevel: effort }
        : budget == null
          ? {}
          : { thinkingBudget: budget };

  // A budget model that can't stop thinking keeps its own default for Off.
  if (asked === "off") {
    return effort === "auto" || !hasLevels
      ? undefined
      : { google: { thinkingConfig: level } };
  }

  return { google: { thinkingConfig: { ...level, includeThoughts: true } } };
}

/**
 * Build Vercel AI Gateway options. The gateway forwards each upstream
 * provider's own options, so the upstream comes from the model id
 * (`anthropic/claude-sonnet-5.5`). Always turns on the gateway's prompt caching,
 * which places Anthropic cache breakpoints for us.
 * @param asked - The level the user picked, before fitting
 * @param effort - The level fitted to the model
 * @param model - Gateway model id (`provider/model`)
 * @returns Gateway plus upstream provider options
 */
function buildGatewayOptions(
  asked: ThinkingEffort,
  effort: ThinkingEffort,
  model: string,
): ProviderOptions {
  const slash = model.indexOf("/");

  // A custom id with no `provider/` prefix has no upstream to pick options for.
  if (slash < 0) {
    return { gateway: { caching: "auto" } };
  }

  const upstream = model.slice(0, slash);
  const upstreamModel = model.slice(slash + 1);

  return {
    gateway: { caching: "auto" },
    ...buildGatewayUpstreamOptions(upstream, asked, effort, upstreamModel),
  };
}

/**
 * Thinking options for the gateway's upstream provider.
 * @param upstream - Upstream provider slug (`anthropic`, `openai`, `google`)
 * @param asked - The level the user picked, before fitting
 * @param effort - The level fitted to the model
 * @param model - Model id without the upstream prefix
 * @returns Upstream provider options, or undefined when it has none
 */
function buildGatewayUpstreamOptions(
  upstream: string,
  asked: ThinkingEffort,
  effort: ThinkingEffort,
  model: string,
): ProviderOptions | undefined {
  switch (upstream) {
    // The direct provider gets summarized thinking and an explicit Off type
    // from its request rewrite, which can't reach the gateway's wire format,
    // so ask for both here.
    case "anthropic":
      return buildAnthropicProviderOptions(
        anthropicEffort(asked, effort),
        model,
        {
          explicitOff: true,
          summarized: true,
        },
      );
    case "openai":
      return buildOpenAIOptions(asked, effort, model);
    case "google":
      return buildGeminiOptions(asked, effort, model);
    default:
      return undefined;
  }
}
