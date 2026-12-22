// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic), Codex (OpenAI)
// SPDX-License-Identifier: MIT

/**
 * AI SDK provider factory for evals.
 * Creates LanguageModel instances from EvalProvider + model string.
 */

import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { createGateway, type LanguageModel } from "ai";
import { localServerRoot } from "#webui/chat/sdk/provider/local-model/local-server-root.ts";
import { settleOllamaThinking } from "#webui/chat/sdk/provider/local-model/ollama-thinking.ts";
import { rewritingFetch } from "#webui/chat/sdk/provider/rewriting-fetch.ts";
import { type EvalProvider } from "#evals/scenarios/types.ts";
import { cacheAnthropicRequest } from "./cache/anthropic-cache.ts";
import { cacheOpenRouterRequest } from "./cache/openrouter-cache.ts";
import { cacheVercelModel } from "./cache/vercel-cache.ts";
import {
  ANTHROPIC_CONFIG,
  GEMINI_CONFIG,
  localApiKey,
  LOCAL_DEFAULT_BASE_URL,
  OPENAI_CONFIG,
  OPENROUTER_CONFIG,
  validateApiKey,
  VERCEL_CONFIG,
} from "#evals/shared/provider-configs.ts";

/**
 * Create an AI SDK LanguageModel for the given provider and model
 *
 * @param provider - The LLM provider
 * @param model - Model identifier string
 * @returns AI SDK LanguageModel instance
 */
export function createProviderModel(
  provider: EvalProvider,
  model: string,
): LanguageModel {
  switch (provider) {
    case "anthropic": {
      const apiKey = validateApiKey(ANTHROPIC_CONFIG);

      return createAnthropic({ apiKey, fetch: cacheAnthropicRequest })(model);
    }

    case "google": {
      const apiKey = validateApiKey(GEMINI_CONFIG);

      return createGoogleGenerativeAI({ apiKey })(model);
    }

    case "openai": {
      const apiKey = validateApiKey(OPENAI_CONFIG);

      return createOpenAI({ apiKey })(model);
    }

    case "openrouter": {
      const apiKey = validateApiKey(OPENROUTER_CONFIG);

      return createOpenRouter({ apiKey, fetch: cacheOpenRouterRequest }).chat(
        model,
      );
    }

    case "vercel": {
      const apiKey = validateApiKey(VERCEL_CONFIG);

      return cacheVercelModel(createGateway({ apiKey })(model));
    }

    case "local": {
      const baseURL = process.env.LOCAL_BASE_URL ?? LOCAL_DEFAULT_BASE_URL;
      const apiKey = localApiKey(baseURL);

      // Use @ai-sdk/openai-compatible (not @ai-sdk/openai): its chatModel
      // surfaces the `reasoning_content` field that LM Studio / Ollama reasoning
      // models emit as thinking deltas, whereas @ai-sdk/openai's chat model
      // silently drops it (matching the webui's lmstudio provider). includeUsage
      // makes the OpenAI-compatible server emit a usage chunk for token counts.
      return createOpenAICompatible({
        name: "local",
        apiKey,
        baseURL,
        includeUsage: true,
        // --thinking sends an effort; Ollama refuses one for a model that
        // can't think. LM Studio takes it for any model.
        fetch: rewritingFetch((body) =>
          settleOllamaThinking(body, localServerRoot(baseURL), "keep"),
        ),
      }).chatModel(model);
    }

    case "antigravity":
    case "claude-code":
    case "codex-code":
    case "vibe":
      throw new Error(
        `${provider} uses a spawned agent CLI transport, not the AI SDK provider.`,
      );

    default: {
      const _exhaustiveCheck: never = provider;

      throw new Error(`Unknown provider: ${String(_exhaustiveCheck)}`);
    }
  }
}
