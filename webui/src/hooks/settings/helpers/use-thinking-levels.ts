// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { findLocalModel } from "#webui/chat/sdk/provider/local-model/local-model-catalog";
import { modelThinkingLevels } from "#webui/chat/sdk/provider/model-thinking-levels";
import { type ThinkingScaleEffort } from "#webui/chat/sdk/provider/thinking-levels";
import { useLocalModels } from "#webui/hooks/settings/helpers/use-local-models";
import { type Provider } from "#webui/types/settings";

/**
 * The thinking levels to offer for a model. For a local server, its own model
 * list says, once it has been read.
 * @param provider - Chat provider
 * @param model - Model id
 * @param baseUrl - The provider's URL setting
 * @returns The levels, weakest first; empty when only Default applies
 */
export function useThinkingLevels(
  provider: Provider,
  model: string,
  baseUrl: string | null | undefined,
): readonly ThinkingScaleEffort[] {
  const localModels = useLocalModels(provider, baseUrl);
  const local =
    provider === "lmstudio" || provider === "ollama"
      ? findLocalModel(localModels, provider, model)
      : undefined;

  return modelThinkingLevels(provider, model, local?.thinkingLevels);
}
