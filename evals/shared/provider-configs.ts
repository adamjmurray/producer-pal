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

/** Provider configuration interface */
export interface ProviderConfig {
  apiKeyEnvVar: string;
  /** Env var read when `apiKeyEnvVar` is unset */
  fallbackApiKeyEnvVar?: string;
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
  // Unsloth Studio refuses every request without its key.
  fallbackApiKeyEnvVar: "UNSLOTH_LOCAL_API_KEY",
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
  // An empty value counts as unset, so a blank LOCAL_API_KEY= falls through.
  const apiKey = [config.apiKeyEnvVar, config.fallbackApiKeyEnvVar]
    .map((name) => (name == null ? undefined : process.env[name]))
    .find((value) => value != null && value !== "");

  if (!apiKey) {
    if (config.apiKeyOptional) {
      return "local";
    }

    throw new Error(`API key for ${config.providerName} is not set`);
  }

  return apiKey;
}

/** All provider configs keyed by provider id (registry order) */
export const PROVIDER_CONFIGS: Record<EvalProvider, ProviderConfig> = {
  anthropic: ANTHROPIC_CONFIG,
  "claude-code": CLAUDE_CODE_CONFIG,
  "codex-code": CODEX_CODE_CONFIG,
  google: GEMINI_CONFIG,
  local: LOCAL_CONFIG,
  openai: OPENAI_CONFIG,
  openrouter: OPENROUTER_CONFIG,
  vercel: VERCEL_CONFIG,
};

/** All valid provider ids (registry order) */
export const PROVIDERS: EvalProvider[] = Object.keys(
  PROVIDER_CONFIGS,
) as EvalProvider[];
