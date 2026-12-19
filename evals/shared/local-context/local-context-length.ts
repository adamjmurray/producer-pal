// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { type EvalProvider } from "#evals/scenarios/types.ts";
import { fetchLocalModelInfo } from "#evals/scenarios/run-scenario/local-model/local-model-info.ts";

/**
 * The context length a local model is loaded with, to bound its default output
 * cap. Never throws; an explicit cap needs no lookup.
 *
 * @param provider - The provider the run uses
 * @param model - The model id the run asked for
 * @param outputTokens - The output cap given, if any
 * @returns The context length, or undefined when not local, not needed or unknown
 */
export async function localContextLength(
  provider: EvalProvider,
  model: string,
  outputTokens: number | undefined,
): Promise<number | undefined> {
  if (provider !== "local" || outputTokens != null) {
    return undefined;
  }

  try {
    const info = await fetchLocalModelInfo(model);

    return info?.contextLength;
  } catch {
    return undefined;
  }
}
