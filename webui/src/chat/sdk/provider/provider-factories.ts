// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createMistral } from "@ai-sdk/mistral";
import { createOpenAI } from "@ai-sdk/openai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { createGateway, type LanguageModel } from "ai";
import { summarizeAdaptiveThinking } from "#webui/chat/sdk/provider/anthropic-thinking-display";
import {
  dropUnusableClaudeReasoning,
  settleOpenRouterReasoningOff,
} from "#webui/chat/sdk/provider/openrouter-reasoning";
import { getThinkingOffType } from "#webui/chat/sdk/provider/thinking-effort";
import { type LocalAiServer } from "#src/shared/config";
import { type Provider } from "#webui/types/settings";
import {
  addCacheControl,
  type AnthropicRequestBody,
} from "#webui/chat/sdk/provider/anthropic-cache-control";
import {
  addOpenRouterCacheControl,
  type OpenRouterRequestBody,
} from "#webui/chat/sdk/provider/openrouter-cache-control";
import {
  rewritingFetch,
  type RewritingFetch,
} from "#webui/chat/sdk/provider/rewriting-fetch";
import { proxyFetchFor } from "#webui/chat/sdk/provider/local-model/local-model-proxy";
import { localServerRoot } from "#webui/chat/sdk/provider/local-model/local-server-root";
import { settleOllamaThinking } from "#webui/chat/sdk/provider/local-model/ollama-thinking";
import { getBaseUrl } from "#webui/utils/provider-url";

/**
 * Creates an AI SDK LanguageModel instance for the given provider.
 * LM Studio, Ollama, Unsloth and custom OpenAI-compatible endpoints use
 * `@ai-sdk/openai-compatible`, which shows the `reasoning_content` or
 * `reasoning` field local models stream as thinking (`@ai-sdk/openai`'s chat
 * model drops both). OpenRouter uses its own SDK; Gemini uses
 * `@ai-sdk/google`; Vercel AI Gateway uses `ai`'s own.
 *
 * @param provider - Producer Pal provider identifier
 * @param modelId - Model identifier string
 * @param apiKey - API key for the provider
 * @param baseUrl - Optional base URL override (for local/custom providers).
 *   Required for the `custom` provider, which has no default endpoint.
 * @returns AI SDK LanguageModel instance
 * @throws If the `custom` provider is used without a base URL
 */
export function createProviderModel(
  provider: Provider,
  modelId: string,
  apiKey: string,
  baseUrl?: string,
): LanguageModel {
  switch (provider) {
    case "anthropic":
      return createAnthropic({
        apiKey,
        headers: { "anthropic-dangerous-direct-browser-access": "true" },
        fetch: transformAnthropicRequest,
      })(modelId);

    case "openai":
      return createOpenAI({ apiKey })(modelId);

    case "openrouter":
      return createOpenRouter({
        apiKey,
        fetch: transformOpenRouterRequest,
      }).chat(modelId);

    case "vercel":
      return createGateway({ apiKey })(modelId);

    case "mistral":
      return createMistral({ apiKey })(modelId);

    case "lmstudio":
      return createOpenAICompatible({
        name: "lmstudio",
        apiKey: apiKey || "not-needed",
        baseURL: localAiUrl("lmstudio", baseUrl),
        // Without includeUsage the SDK omits `stream_options.include_usage`, so
        // OpenAI-compatible servers never emit a usage chunk and token counts
        // stay undefined (show as 0 in the UI).
        includeUsage: true,
      }).chatModel(modelId);

    case "ollama": {
      const ollamaUrl = localAiUrl("ollama", baseUrl);

      return createOpenAICompatible({
        name: "ollama",
        apiKey: apiKey || "not-needed",
        baseURL: ollamaUrl,
        // See lmstudio note.
        includeUsage: true,
        fetch: rewritingFetch((body) =>
          settleOllamaThinking(body, localServerRoot(ollamaUrl), "drop"),
        ),
      }).chatModel(modelId);
    }

    case "unsloth": {
      const unslothUrl = localAiUrl("unsloth", baseUrl);

      return createOpenAICompatible({
        name: "unsloth",
        apiKey,
        baseURL: unslothUrl,
        // Unsloth refuses the page's origin; see proxyFetchFor.
        fetch: proxyFetchFor("unsloth", unslothUrl),
        // See lmstudio note.
        includeUsage: true,
      }).chatModel(modelId);
    }

    case "custom": {
      // Unlike the local providers, the custom provider has no default endpoint and
      // its baseUrl setting defaults to "". An empty baseURL makes
      // @ai-sdk/openai-compatible fail with an opaque request error, so require
      // it up front with an actionable message.
      const customBaseUrl = baseUrl?.trim();

      if (!customBaseUrl) {
        throw new Error(
          "The custom provider requires a URL. Set the OpenAI-compatible API endpoint URL (e.g. https://api.example.com/v1) in the connection settings.",
        );
      }

      return createOpenAICompatible({
        name: "custom",
        apiKey,
        baseURL: customBaseUrl,
        // A local server may send no CORS headers; see proxyFetchFor.
        fetch: proxyFetchFor("custom", customBaseUrl),
        // See lmstudio note: required for OpenAI-compatible servers to report
        // token usage in streaming responses.
        includeUsage: true,
      }).chatModel(modelId);
    }

    case "gemini":
      return createGoogleGenerativeAI({ apiKey })(modelId);

    /* v8 ignore start -- exhaustive switch: all provider values handled above */
    default: {
      const _exhaustive: never = provider;

      return _exhaustive;
    }
    /* v8 ignore stop */
  }
}

/**
 * Rewrites the outgoing Anthropic request: `display: "summarized"` for adaptive
 * thinking, and prompt-caching breakpoints over the static prefix. Both are
 * wire-level because the AI SDK has no providerOptions for either — `display`
 * isn't supported yet, and placing `cache_control` exactly is far simpler on
 * the final request than through the provider-agnostic message builder.
 */
export const transformAnthropicRequest: RewritingFetch = rewritingFetch(
  (body) => applyAnthropicRewrites(body as AnthropicRequestBody),
);

/**
 * Apply the Anthropic wire-level rewrites to a parsed request body.
 * @param body - Parsed Anthropic request body (mutated in place)
 * @returns True when anything changed
 */
function applyAnthropicRewrites(body: AnthropicRequestBody): boolean {
  let modified = summarizeAdaptiveThinking(body);
  const offType = omittedThinkingOffType(body);

  if (offType != null) {
    // On adaptive-by-default models (Sonnet 5+), an omitted `thinking` field
    // runs adaptive thinking. The app omits `thinking` only for the "Off"
    // level, so inject what the model accepts for off: `between_tools` on
    // Sonnet 5.5 (400s on `disabled`), `disabled` elsewhere. Legacy (Haiku
    // 4.5) and always-on models keep the omitted-thinking body.
    body.thinking = { type: offType };
    modified = true;
  }

  // Called before the OR, not inside it: the breakpoints go on every request,
  // whether or not the thinking fields above changed.
  const cached = addCacheControl(body);

  return modified || cached;
}

/**
 * The `thinking` type to inject for a request that omits it (the app's "Off"),
 * or undefined to leave it omitted: always-on models (Opus 5.5 / Fable / Mythos)
 * and pre-3.7 models (via the free-text "Other..." input) both 400 on an
 * injected field.
 * @param body - Parsed Anthropic request body
 * @returns The thinking type to inject, or undefined
 */
function omittedThinkingOffType(
  body: AnthropicRequestBody,
): "disabled" | "between_tools" | undefined {
  return body.thinking == null && typeof body.model === "string"
    ? getThinkingOffType(body.model)
    : undefined;
}

/**
 * Rewrites the outgoing OpenRouter request: settles the "Off" reasoning effort
 * for the model, takes Claude's signed reasoning off earlier turns when the
 * request can't use it, and adds `cache_control` breakpoints for Anthropic and Gemini
 * models, which don't cache without them. The body is OpenAI-chat-shaped, so
 * breakpoints land inside message content blocks rather than on separate
 * system/tools fields.
 */
export const transformOpenRouterRequest: RewritingFetch = rewritingFetch(
  async (body) => {
    // Every step runs: `||` would skip the later ones once an earlier one changed.
    // The drop comes after the Off settle, which decides whether reasoning stays.
    const settled = await settleOpenRouterReasoningOff(
      body as OpenRouterRequestBody,
    );
    const dropped = dropUnusableClaudeReasoning(body as OpenRouterRequestBody);
    const cached = addOpenRouterCacheControl(body as OpenRouterRequestBody);

    return settled || dropped || cached;
  },
);

/**
 * A local AI server's `/v1` URL: the setting or the default, through the relay
 * when the page was opened from another device (see `relayLocalAiUrl`).
 * @param provider - A local AI server
 * @param baseUrl - The URL setting, if any
 * @returns The URL the SDK calls
 */
function localAiUrl(provider: LocalAiServer, baseUrl?: string): string {
  return getBaseUrl(provider, baseUrl) as string;
}
