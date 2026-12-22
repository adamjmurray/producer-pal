// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { contextModelName } from "#src/shared/config";
import { type Provider } from "#webui/types/settings";

/**
 * The model id a new conversation chats with. Ollama's `/v1` ignores a context
 * size in the request, so a model with a size set is chatted with as its
 * `<model>-ctx<N>` copy. The conversation locks that id, so it keeps its size
 * when the setting changes later. LM Studio loads at the size on the server, so
 * its id stays as it is.
 * @param provider - Chat provider
 * @param model - The model setting
 * @param contextLengths - The provider's context sizes, by model
 * @returns The id to chat with
 */
export function chatModelId(
  provider: Provider,
  model: string,
  contextLengths: Record<string, number> | undefined,
): string {
  const tokens = contextLengths?.[model];

  return provider === "ollama" && tokens != null
    ? contextModelName(model, tokens)
    : model;
}
