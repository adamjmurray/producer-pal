// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { DEFAULT_LOCAL_URLS } from "#webui/lib/constants/provider-urls";
import {
  OLLAMA_THINKING,
  onScale,
} from "#webui/chat/sdk/provider/model-thinking-levels";
import { type ThinkingScaleEffort } from "#webui/chat/sdk/provider/thinking-levels";
import { relayLocalAiUrl } from "#webui/chat/sdk/provider/local-model/local-ai-relay";
import { localServerRoot } from "#webui/chat/sdk/provider/local-model/local-server-root";
import { type Provider } from "#webui/types/settings";
import { withDefaultUrl } from "#webui/utils/provider-url";
import { lmStudioModelKey } from "#webui/chat/sdk/provider/local-model/context-size/lm-studio-context";
import { fetchUnslothModels } from "#webui/chat/sdk/provider/local-model/unsloth-models";

/** A chat model a local server has downloaded */
export interface LocalModel {
  /** The id to chat with */
  id: string;
  /** Whether it's loaded in memory now */
  loaded: boolean;
  /** Context length it was loaded with; absent when not loaded or unknown */
  contextLength?: number;
  /** The most context it takes; only LM Studio's list says */
  maxContextLength?: number;
  /** Thinking levels it takes; absent when the server doesn't say */
  thinkingLevels?: ThinkingScaleEffort[];
  /** The selected variant's quantization (LM Studio), e.g. "Q4_K_M" */
  quantization?: string;
  /**
   * How many variants are downloaded, when more than one (LM Studio). Only
   * the one selected in LM Studio loads: its API can't pick another.
   */
  variantCount?: number;
}

/** A local server whose context size the chat UI can set */
export type LocalProvider = "lmstudio" | "ollama";

/** A local server whose model list the chat UI reads */
export type ModelListProvider = LocalProvider | "unsloth";

const LOOKUP_TIMEOUT_MS = 3000;

interface LmStudioModel {
  key: string;
  type?: string;
  max_context_length?: number;
  quantization?: { name?: string };
  variants?: string[];
  loaded_instances?: { config?: { context_length?: number } }[];
  capabilities?: { reasoning?: { allowed_options?: string[] } };
}

// Each server's last model list, keyed by provider and server root.
const lastRead = new Map<string, LocalModel[]>();

interface OllamaTag {
  name: string;
  capabilities?: string[];
}

interface OllamaLoaded {
  name: string;
  context_length?: number;
}

/**
 * List the chat models a local server has downloaded, from its own API (the
 * OpenAI-style `/v1/models` doesn't say what's loaded). Never throws.
 *
 * Read the context length back from here, never assume the configured one:
 * LM Studio pads it per parallel slot. LM Studio also lists a loaded model as
 * unloaded when a different variant of it is selected, so a missing context
 * length means "unknown", never "use the model's maximum".
 * @param provider - Local provider
 * @param baseUrl - The provider's URL setting, with or without `/v1`
 * @param apiKey - The provider's API key (Unsloth needs one)
 * @returns The models, or undefined when the server can't be read
 */
export async function fetchLocalModels(
  provider: ModelListProvider,
  baseUrl: string | undefined,
  apiKey = "",
): Promise<LocalModel[] | undefined> {
  const root = localServerRootFor(provider, baseUrl);

  if (root == null || (provider === "unsloth" && apiKey === "")) {
    return undefined;
  }

  const models =
    provider === "lmstudio"
      ? await fetchLmStudioModels(root)
      : provider === "ollama"
        ? await fetchOllamaModels(root)
        : await fetchUnslothModels(root, apiKey, LOOKUP_TIMEOUT_MS);

  if (models != null) {
    lastRead.set(`${provider} ${root}`, models);
  }

  return models;
}

/**
 * The thinking levels a local server last said a model takes, so a request
 * fits the level the same way the thinking menu shows it.
 * @param provider - Chat provider
 * @param baseUrl - The provider's URL setting
 * @param modelId - Model the chat uses
 * @returns The levels, or undefined when not local or not read yet
 */
export function knownThinkingLevels(
  provider: Provider,
  baseUrl: string | undefined,
  modelId: string,
): ThinkingScaleEffort[] | undefined {
  if (provider !== "lmstudio" && provider !== "ollama") {
    return undefined;
  }

  const models = lastRead.get(
    `${provider} ${localServerRootFor(provider, baseUrl)}`,
  );

  return findLocalModel(models, provider, modelId)?.thinkingLevels;
}

/**
 * A lookup of the context length a local model is loaded with, for the chat
 * client to call each turn, or undefined for a cloud provider.
 * @param provider - Chat provider
 * @param baseUrl - The provider's URL setting
 * @param modelId - Model the chat uses
 * @param apiKey - The provider's API key (Unsloth needs one)
 * @returns The lookup, or undefined when the provider can't report one
 */
export function contextLengthLookup(
  provider: Provider,
  baseUrl: string | undefined,
  modelId: string,
  apiKey?: string,
): (() => Promise<number | undefined>) | undefined {
  if (!isModelListProvider(provider)) {
    return undefined;
  }

  return async () => {
    const models = await fetchLocalModels(provider, baseUrl, apiKey);

    return findLocalModel(models, provider, modelId)?.contextLength;
  };
}

/**
 * Find a model in a local server's list, matching ids the way the server
 * does (LM Studio's `@variant` and Ollama's `:latest` don't count).
 * @param models - The server's models, if read
 * @param provider - Local provider
 * @param modelId - Model the chat uses
 * @returns The model, or undefined when it isn't listed
 */
export function findLocalModel(
  models: LocalModel[] | undefined,
  provider: ModelListProvider,
  modelId: string,
): LocalModel | undefined {
  const key = modelKey(provider, modelId);

  return models?.find((m) => modelKey(provider, m.id) === key);
}

/**
 * Whether the chat UI reads this provider's model list from its server.
 * @param provider - Chat provider
 * @returns True for Bionic / LM Studio, Ollama and Unsloth
 */
export function isModelListProvider(
  provider: Provider,
): provider is ModelListProvider {
  return (
    provider === "lmstudio" || provider === "ollama" || provider === "unsloth"
  );
}

// The id the server lists a model under: LM Studio drops `@variant`, Ollama
// drops `:latest`.
function modelKey(provider: ModelListProvider, id: string): string {
  const key = id.trim().toLowerCase();

  if (provider === "lmstudio") {
    return lmStudioModelKey(key);
  }

  return provider === "ollama" ? key.replace(/:latest$/, "") : key;
}

async function fetchLmStudioModels(
  root: string,
): Promise<LocalModel[] | undefined> {
  const body = (await getJson(`${root}/api/v1/models`)) as
    | { models?: LmStudioModel[] }
    | undefined;

  if (!Array.isArray(body?.models)) {
    return undefined;
  }

  return body.models
    .filter((m) => m.type == null || m.type === "llm")
    .map((m) => {
      const instance = m.loaded_instances?.[0];
      // A model that can't reason has no `reasoning`. "on" isn't a level: it's
      // what Default runs.
      const thinkingLevels =
        m.capabilities == null
          ? undefined
          : onScale(m.capabilities.reasoning?.allowed_options ?? []);

      return withContextLength(
        {
          id: m.key,
          loaded: instance != null,
          ...(isLength(m.max_context_length) && {
            maxContextLength: m.max_context_length,
          }),
          ...(thinkingLevels && { thinkingLevels }),
          ...(typeof m.quantization?.name === "string" && {
            quantization: m.quantization.name,
          }),
          ...((m.variants?.length ?? 0) > 1 && {
            variantCount: m.variants?.length,
          }),
        },
        instance?.config?.context_length,
      );
    });
}

async function fetchOllamaModels(
  root: string,
): Promise<LocalModel[] | undefined> {
  const [tags, ps] = await Promise.all([
    getJson(`${root}/api/tags`) as Promise<
      { models?: OllamaTag[] } | undefined
    >,
    getJson(`${root}/api/ps`) as Promise<
      { models?: OllamaLoaded[] } | undefined
    >,
  ]);

  if (!Array.isArray(tags?.models)) {
    return undefined;
  }

  const loaded = new Map((ps?.models ?? []).map((m) => [m.name, m]));

  return tags.models
    .filter((m) => m.capabilities?.includes("embedding") !== true)
    .map((m) => {
      const running = loaded.get(m.name);
      const thinkingLevels =
        m.capabilities == null
          ? undefined
          : m.capabilities.includes("thinking")
            ? [...OLLAMA_THINKING]
            : [];

      return withContextLength(
        {
          id: shortOllamaName(m.name),
          loaded: running != null,
          ...(thinkingLevels && { thinkingLevels }),
        },
        running?.context_length,
      );
    });
}

// Ollama runs `:latest` for a bare name, so show it bare like the presets.
function shortOllamaName(name: string): string {
  return name.replace(/:latest$/, "");
}

function withContextLength(
  model: LocalModel,
  contextLength: number | undefined,
): LocalModel {
  return isLength(contextLength) ? { ...model, contextLength } : model;
}

function isLength(value: unknown): value is number {
  return typeof value === "number" && value > 0;
}

/**
 * The root of a local server's own API (`/api/...`), reached through the
 * relay on a page opened from another device.
 * @param provider - Local provider
 * @param baseUrl - The provider's URL setting, with or without `/v1`
 * @returns The root, or undefined when the URL is invalid
 */
export function localServerRootFor(
  provider: ModelListProvider,
  baseUrl: string | undefined,
): string | undefined {
  try {
    return localServerRoot(
      relayLocalAiUrl(
        provider,
        withDefaultUrl(baseUrl, DEFAULT_LOCAL_URLS[provider] as string),
      ),
    );
  } catch {
    return undefined;
  }
}

async function getJson(url: string): Promise<unknown> {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
    });

    return response.ok ? await response.json() : undefined;
  } catch {
    return undefined;
  }
}
