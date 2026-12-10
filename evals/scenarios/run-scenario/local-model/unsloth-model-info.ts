// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { type LocalModelInfo } from "./local-model-info.ts";
import { fetchLocalServerJson } from "./local-server-fetch.ts";

interface UnslothModel {
  id: string;
  owned_by?: string;
  quant?: string;
  context_length?: number;
  loaded?: boolean;
}

/**
 * Describe a loaded model on an Unsloth Studio server from its `/v1/models`
 * listing, which adds the quant and loaded context length to each entry.
 *
 * @param modelId - Model id the run requested
 * @param baseUrl - Local server base URL
 * @returns Model build details, or undefined when the model isn't loaded there
 */
export async function fetchUnslothModelInfo(
  modelId: string,
  baseUrl: string,
): Promise<LocalModelInfo | undefined> {
  const list = (await fetchLocalServerJson("/v1/models", baseUrl)) as
    | { data?: UnslothModel[] }
    | undefined;
  const id = modelId.toLowerCase();
  const model = list?.data?.find(
    (m) =>
      m.owned_by === "unsloth-studio" &&
      m.loaded === true &&
      m.id.toLowerCase() === id,
  );

  if (model == null) {
    return undefined;
  }

  return {
    variant: model.quant != null ? `${model.id}@${model.quant}` : model.id,
    ...(model.quant != null && { quantization: model.quant }),
    ...(model.context_length != null && {
      contextLength: model.context_length,
    }),
  };
}
