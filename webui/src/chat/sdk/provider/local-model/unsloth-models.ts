// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { type LocalModel } from "#webui/chat/sdk/provider/local-model/local-model-catalog";
import { proxyFetchFor } from "#webui/chat/sdk/provider/local-model/local-model-proxy";

interface UnslothModel {
  id?: unknown;
  loaded?: boolean;
  quant?: string;
  context_length?: number;
  max_context_length?: number;
}

/**
 * List the models Unsloth has downloaded, from its `/v1/models`, which adds
 * whether each is loaded and at what context size. Unsloth refuses every call
 * without its API key, and refuses the chat page's origin, so the call goes
 * through the Producer Pal server on this computer. Never throws.
 * @param root - Unsloth's root URL (or the relay's, from another device)
 * @param apiKey - Unsloth API key
 * @param timeoutMs - How long to wait for the list
 * @returns The models, or undefined when the list can't be read
 */
export async function fetchUnslothModels(
  root: string,
  apiKey: string,
  timeoutMs: number,
): Promise<LocalModel[] | undefined> {
  const url = `${root}/v1/models`;

  try {
    const send = proxyFetchFor("unsloth", url) ?? fetch;
    const response = await send(url, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const body = response.ok
      ? ((await response.json()) as { data?: (UnslothModel | null)[] })
      : undefined;

    return Array.isArray(body?.data)
      ? body.data.filter(hasId).map(toLocalModel)
      : undefined;
  } catch {
    return undefined;
  }
}

function hasId(m: UnslothModel | null): m is UnslothModel & { id: string } {
  return typeof m?.id === "string" && m.id.trim() !== "";
}

function toLocalModel(m: UnslothModel & { id: string }): LocalModel {
  const loaded = m.loaded === true;

  return {
    id: m.id,
    loaded,
    ...(loaded &&
      isLength(m.context_length) && { contextLength: m.context_length }),
    ...(isLength(m.max_context_length) && {
      maxContextLength: m.max_context_length,
    }),
    ...(typeof m.quant === "string" && { quantization: m.quant }),
  };
}

function isLength(value: unknown): value is number {
  return typeof value === "number" && value > 0;
}
