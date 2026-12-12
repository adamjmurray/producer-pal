// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { useEffect, useState } from "preact/hooks";
import { contextModelName } from "#src/shared/config";
import { localServerCall } from "#webui/chat/sdk/provider/local-model/context-size/local-server-request";
import { readOllamaMaxContext } from "#webui/chat/sdk/provider/local-model/context-size/ollama-context";
import {
  findLocalModel,
  type LocalProvider,
  localServerRootFor,
} from "#webui/chat/sdk/provider/local-model/local-model-catalog";
import { useLocalModels } from "#webui/hooks/settings/helpers/use-local-models";

export interface ContextSizeInfo {
  /** The most context the model takes, when the server says */
  max?: number;
  /** The context it is loaded with now, when loaded and the server says */
  loadedAt?: number;
}

/**
 * What the server says about a model's context: its maximum and the size it is
 * loaded at. For Ollama the loaded size is the copy's, when a size was applied.
 *
 * @param provider - Local provider
 * @param baseUrl - The provider's URL setting
 * @param model - The model setting
 * @param applied - The size applied to the model, if any
 * @returns What is known
 */
export function useContextSizeInfo(
  provider: LocalProvider,
  baseUrl: string | undefined,
  model: string,
  applied: number | undefined,
): ContextSizeInfo {
  const models = useLocalModels(provider, baseUrl);
  const ollamaMax = useOllamaMaxContext(provider, baseUrl, model);
  const listed = findLocalModel(
    models,
    provider,
    provider === "ollama" && applied != null
      ? contextModelName(model, applied)
      : model,
  );
  const max =
    provider === "ollama"
      ? ollamaMax
      : findLocalModel(models, provider, model)?.maxContextLength;

  return {
    ...(max != null && { max }),
    ...(listed?.contextLength != null && { loadedAt: listed.contextLength }),
  };
}

// Ollama's model list doesn't carry the maximum: ask about the one model.
function useOllamaMaxContext(
  provider: LocalProvider,
  baseUrl: string | undefined,
  model: string,
): number | undefined {
  const [max, setMax] = useState<{ key: string; value?: number }>();
  const root =
    provider === "ollama" ? localServerRootFor(provider, baseUrl) : null;
  const key = `${root ?? ""} ${model}`;

  useEffect(() => {
    if (root == null || model === "") {
      return undefined;
    }

    let current = true;

    readOllamaMaxContext(localServerCall("Ollama", root), model).then(
      (value) => current && setMax({ key, value }),
      () => current && setMax({ key }),
    );

    return () => {
      current = false;
    };
  }, [root, model, key]);

  return max?.key === key ? max.value : undefined;
}
