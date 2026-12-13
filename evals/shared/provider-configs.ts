// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic), Codex (OpenAI)
// SPDX-License-Identifier: MIT

/**
 * Centralized provider configuration for all LLM providers
 *
 * This module provides a single source of truth for provider settings
 * used across chat and eval code.
 */

import { type EvalProvider } from "#evals/scenarios/types.ts";
import { isLoopbackHost } from "#src/shared/config.ts";

/** Provider configuration interface */
export interface ProviderConfig {
  apiKeyEnvVar: string;
  providerName: string;
  defaultModel: string;
  /** If true, missing API key returns a fallback instead of throwing */
  apiKeyOptional?: boolean;
}

/** Anthropic provider configuration */
export const ANTHROPIC_CONFIG: ProviderConfig = {
  apiKeyEnvVar: "ANTHROPIC_KEY",
  providerName: "Anthropic",
  defaultModel: "claude-sonnet-5-5",
};

/** Antigravity CLI subscription provider configuration */
export const ANTIGRAVITY_CONFIG: ProviderConfig = {
  apiKeyEnvVar: "",
  providerName: "Antigravity CLI",
  defaultModel: "gemini-4-hydrogen",
  apiKeyOptional: true,
};

/** Claude Code CLI subscription provider configuration */
export const CLAUDE_CODE_CONFIG: ProviderConfig = {
  apiKeyEnvVar: "",
  providerName: "Claude Code CLI",
  defaultModel: "sonnet",
  apiKeyOptional: true,
};

/** Codex CLI subscription provider configuration */
export const CODEX_CODE_CONFIG: ProviderConfig = {
  apiKeyEnvVar: "",
  providerName: "Codex CLI",
  defaultModel: "luna",
  apiKeyOptional: true,
};

/** Judge for `llm_judge` assertions when `-j` is not given. */
export const DEFAULT_JUDGE_MODEL = "codex-code/luna";

/** Google Gemini provider configuration */
export const GEMINI_CONFIG: ProviderConfig = {
  apiKeyEnvVar: "GEMINI_KEY",
  providerName: "Gemini",
  defaultModel: "gemini-4-neon",
};

/** OpenAI provider configuration */
export const OPENAI_CONFIG: ProviderConfig = {
  apiKeyEnvVar: "OPENAI_KEY",
  providerName: "OpenAI",
  defaultModel: "gpt-6.1-terra",
};

/** OpenRouter provider configuration */
export const OPENROUTER_CONFIG: ProviderConfig = {
  apiKeyEnvVar: "OPENROUTER_KEY",
  providerName: "OpenRouter",
  defaultModel: "google/gemini-4-neon",
};

/** Vercel AI Gateway provider configuration */
export const VERCEL_CONFIG: ProviderConfig = {
  apiKeyEnvVar: "VERCEL_AI_GATEWAY_KEY",
  providerName: "Vercel AI Gateway",
  defaultModel: "google/gemini-4-neon",
};

/** Local OpenAI-compatible server configuration (Ollama, LM Studio, Unsloth, etc.) */
export const LOCAL_CONFIG: ProviderConfig = {
  apiKeyEnvVar: "LOCAL_API_KEY",
  providerName: "Local",
  defaultModel: "",
  apiKeyOptional: true,
};

/** Where the local provider looks when --base-url / LOCAL_BASE_URL is unset. */
export const LOCAL_DEFAULT_BASE_URL = "http://localhost:11434/v1";

/**
 * Validate API key is present in environment
 *
 * @param config - Provider configuration
 * @returns The API key, or "local" fallback when apiKeyOptional is true
 * @throws Error if API key is not set and not optional
 */
export function validateApiKey(config: ProviderConfig): string {
  // An empty value counts as unset.
  const apiKey = process.env[config.apiKeyEnvVar];

  if (!apiKey) {
    if (config.apiKeyOptional) {
      return "local";
    }

    throw new Error(`API key for ${config.providerName} is not set`);
  }

  return apiKey;
}

/** Unsloth Studio's default port. */
const UNSLOTH_PORT = "8888";

/**
 * The API key for a local server. `LOCAL_API_KEY` goes to any server;
 * `UNSLOTH_LOCAL_API_KEY` only to Unsloth Studio, which refuses every request
 * without a key, so it never reaches Ollama, LM Studio or a LAN host. Unsloth
 * is recognized by its default address, `localhost:8888`; for one elsewhere,
 * set `LOCAL_API_KEY`.
 *
 * @param baseUrl - The local server's base URL
 * @returns The key, or "local" when none applies
 */
export function localApiKey(baseUrl: string): string {
  const keys = [process.env.LOCAL_API_KEY];

  if (isUnslothUrl(baseUrl)) {
    keys.push(process.env.UNSLOTH_LOCAL_API_KEY);
  }

  // An empty value counts as unset.
  return keys.find((key) => key != null && key !== "") ?? "local";
}

function isUnslothUrl(baseUrl: string): boolean {
  try {
    const { host, port } = new URL(baseUrl);

    return port === UNSLOTH_PORT && isLoopbackHost(host);
  } catch {
    return false;
  }
}

/** Mistral Vibe CLI subscription provider configuration */
export const VIBE_CONFIG: ProviderConfig = {
  apiKeyEnvVar: "",
  providerName: "Mistral Vibe CLI",
  defaultModel: "mistral-large-4",
  apiKeyOptional: true,
};

/** All provider configs keyed by provider id (registry order) */
export const PROVIDER_CONFIGS: Record<EvalProvider, ProviderConfig> = {
  anthropic: ANTHROPIC_CONFIG,
  antigravity: ANTIGRAVITY_CONFIG,
  "claude-code": CLAUDE_CODE_CONFIG,
  "codex-code": CODEX_CODE_CONFIG,
  google: GEMINI_CONFIG,
  local: LOCAL_CONFIG,
  openai: OPENAI_CONFIG,
  openrouter: OPENROUTER_CONFIG,
  vercel: VERCEL_CONFIG,
  vibe: VIBE_CONFIG,
};

/** All valid provider ids (registry order) */
export const PROVIDERS: EvalProvider[] = Object.keys(
  PROVIDER_CONFIGS,
) as EvalProvider[];
