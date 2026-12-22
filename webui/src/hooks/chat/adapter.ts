// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import {
  isMistralModelId,
  MAX_REQUEST_IMAGES,
  MISTRAL_MAX_REQUEST_IMAGES,
} from "#webui/chat/sdk/build-model-messages";
import { ChatSdkClient } from "#webui/chat/sdk/client";
import { formatChatMessages } from "#webui/chat/sdk/formatter";
import {
  contextLengthLookup,
  knownThinkingLevels,
} from "#webui/chat/sdk/provider/local-model/local-model-catalog";
import { createProviderModel } from "#webui/chat/sdk/provider/provider-factories";
import {
  type ChatClientConfig,
  type ChatImage,
  type ChatMessage,
  type SubagentConfigOverride,
} from "#webui/chat/sdk/types";
import {
  resolveLockedNotation,
  resolveLockedSmallModelMode,
  resolveMaxToolSteps,
} from "#webui/hooks/chat/helpers/streaming/locked-settings";
import { type ProviderOptions } from "@ai-sdk/provider-utils";
import { buildProviderOptions } from "#webui/chat/sdk/provider/provider-options";
import {
  type ResolvedSubagentPreset,
  SUBAGENT_PRESET_PARAM,
} from "#webui/hooks/settings/presets/preset-extra-params";
import { resolveSystemInstruction } from "#webui/lib/config";
import { normalizeErrorMessage } from "#webui/lib/error-formatters";
import { type Provider } from "#webui/types/settings";
import { type ChatAdapter } from "./use-chat-types";
import { errorMessage } from "#src/shared/error-message";

/**
 * Build the model/inference override a spawned worker runs under from the
 * user's resolved "Subagent preset". Returns undefined to inherit the
 * orchestrator config (no preset chosen). A preset that can't build a model
 * (e.g. a `custom` provider missing its base URL) must NOT break the
 * orchestrator's own chat init, so failures warn and fall back to inherit.
 * @param preset - The resolved subagent preset, or undefined to inherit
 * @returns The worker override, or undefined to inherit
 */
function buildSubagentConfig(
  preset: ResolvedSubagentPreset | undefined,
): SubagentConfigOverride | undefined {
  if (preset == null) {
    return undefined;
  }

  try {
    return {
      model: createProviderModel(
        preset.provider,
        preset.model,
        preset.apiKey,
        preset.baseUrl,
      ),
      smallModelMode: preset.smallModelMode,
      providerOptions: buildLocalAwareOptions(
        preset.provider,
        preset.thinking,
        preset.model,
        preset.baseUrl,
      ),
      buildProviderOptions: (overrideThinking: string) =>
        buildLocalAwareOptions(
          preset.provider,
          overrideThinking,
          preset.model,
          preset.baseUrl,
        ),
      lookupContextLength: contextLengthLookup(
        preset.provider,
        preset.baseUrl,
        preset.model,
        preset.apiKey,
      ),
      // Carry the preset's toolset through; buildWorkerConfig replaces the
      // worker's tools with it (and always re-strips spawn_subagent).
      enabledTools: preset.enabledTools,
      // And its notation, which reaches the worker's MCP requests and its
      // briefing fetch as the per-request header — so a stark worker can serve a
      // bar|beat orchestrator without either one touching the device global.
      // Conditional, not `notation: preset.notation`: buildWorkerConfig spreads
      // this whole object over the clone, so a present-but-undefined key would
      // erase an inherited notation rather than leaving it alone.
      ...(preset.notation ? { notation: preset.notation } : {}),
    };
  } catch (error) {
    console.warn(
      "Subagent preset could not be built; subagents will inherit " +
        `the current settings. ${errorMessage(error)}`,
    );

    return undefined;
  }
}

/**
 * AI SDK adapter for the generic useChat hook.
 * Routes all providers through the Vercel AI SDK's streamText function.
 */
export const chatAdapter: ChatAdapter<
  ChatSdkClient,
  ChatMessage,
  ChatClientConfig
> = {
  createClient(apiKey: string, config: ChatClientConfig): ChatSdkClient {
    return new ChatSdkClient(apiKey, config);
  },

  buildConfig(
    model: string,
    thinking: string,
    enabledTools: Record<string, boolean>,
    chatHistory: ChatMessage[] | undefined,
    extraParams?: Record<string, unknown>,
  ): ChatClientConfig {
    const provider = extraParams?.provider as Provider;
    const baseUrl = extraParams?.baseUrl as string | undefined;
    const apiKey = extraParams?.apiKey as string;
    // Full-replace custom system prompt (~/.producer-pal/system-prompt.md): any
    // non-blank content wholly replaces the built-in instruction; blank/absent
    // falls back to the default. A restored conversation passes its locked
    // snapshot (lockedSystemInstruction) so continuing it keeps sending what it
    // started with, even after the global override changes; a brand-new
    // conversation has none and resolves the current override instead.
    const systemInstructionOverride = extraParams?.systemInstructionOverride as
      | string
      | undefined;
    const lockedSystemInstruction = extraParams?.lockedSystemInstruction as
      | string
      | null
      | undefined;
    const systemInstruction =
      lockedSystemInstruction ??
      resolveSystemInstruction(systemInstructionOverride);
    // Carried onto the config so client.initialize sends it as the per-request
    // MCP header (schema shrink + basic skills variant for this caller). Locked
    // like the instruction: a restored conversation passes its snapshot
    // (lockedSmallModelMode) and keeps the schemas and skills it started with.
    const smallModelMode = resolveLockedSmallModelMode(extraParams ?? {});
    // Same idea for notation, which the chat also sends per-request rather than
    // letting every call fall through to the device global — otherwise flipping
    // the dropdown re-teaches an open conversation mid-turn and the next tool
    // call parses its notes as something else. A restored conversation passes its
    // locked snapshot (lockedNotation) so continuing it keeps parsing the way it
    // was written; a brand-new one takes the current setting. Null when neither
    // exists: no header, device global wins, external MCP clients unaffected.
    const notation = resolveLockedNotation(extraParams ?? {});
    const maxToolSteps = resolveMaxToolSteps(extraParams ?? {});

    const languageModel = createProviderModel(provider, model, apiKey, baseUrl);
    const providerOptions = buildLocalAwareOptions(
      provider,
      thinking,
      model,
      baseUrl,
    );
    // Resolve the "Subagent preset" (if any) to the model/inference a
    // spawned worker runs under; buildWorkerConfig layers it over the clone.
    const subagentConfig = buildSubagentConfig(
      extraParams?.[SUBAGENT_PRESET_PARAM] as
        | ResolvedSubagentPreset
        | undefined,
    );

    // Temperature is no longer sent: it was phased-out dead config (no UI, pinned
    // at 1.0) so the request now carries no `temperature` and each provider
    // applies its own default. Adaptive Anthropic / OpenAI reasoning models — the
    // ones that 400 on a non-default temperature — are satisfied by sending none.

    return {
      model: languageModel,
      systemInstruction,
      enabledTools,
      smallModelMode,
      providerOptions,
      buildProviderOptions: (overrideThinking: string) =>
        buildLocalAwareOptions(provider, overrideThinking, model, baseUrl),
      lookupContextLength: contextLengthLookup(
        provider,
        baseUrl,
        model,
        apiKey,
      ),
      maxRequestImages:
        provider === "mistral" || isMistralModelId(model)
          ? MISTRAL_MAX_REQUEST_IMAGES
          : MAX_REQUEST_IMAGES,
      chatHistory,
      subagentConfig,
      // The user's per-turn step budget, pinned for the life of this client:
      // client.initialize() reads it once. Changing the setting takes effect on
      // the next conversation, which the settings notice says.
      maxSteps: maxToolSteps,
      // Conditional: ChatClientConfig.notation is optional and a present-but-
      // undefined key would still be read as "the caller has an opinion".
      ...(notation ? { notation } : {}),
    };
  },

  formatMessages: formatChatMessages,

  createErrorMessage(error: unknown, chatHistory: ChatMessage[]) {
    chatHistory.push({
      role: "assistant",
      content: normalizeErrorMessage(error),
      isError: true,
      createdAt: Date.now(),
    });

    return formatChatMessages(chatHistory);
  },

  extractUserMessage(message: ChatMessage): string | undefined {
    return message.role === "user" ? message.content.trim() : undefined;
  },

  extractUserImages(message: ChatMessage): ChatImage[] | undefined {
    return message.role === "user" ? message.images : undefined;
  },

  createUserMessage(text: string, images?: ChatImage[]): ChatMessage {
    return {
      role: "user",
      content: text,
      createdAt: Date.now(),
      ...(images?.length ? { images } : {}),
    };
  },

  createCompactionSummary(summary: string): ChatMessage {
    return {
      role: "user",
      content: summary,
      isCompactionSummary: true,
      createdAt: Date.now(),
    };
  },
};

/**
 * Provider options, fitted to a local model's own levels once its server has
 * listed them, as the thinking menu is.
 * @param provider - Chat provider
 * @param thinking - Thinking setting
 * @param model - Model id
 * @param baseUrl - The provider's URL setting
 * @returns Provider options for streamText
 */
function buildLocalAwareOptions(
  provider: Provider,
  thinking: string,
  model: string,
  baseUrl: string | undefined,
): ProviderOptions | undefined {
  return buildProviderOptions(
    provider,
    thinking,
    model,
    knownThinkingLevels(provider, baseUrl, model),
  );
}
