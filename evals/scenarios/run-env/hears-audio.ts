// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type ModelSpec } from "#evals/shared/parse-model-arg.ts";

/**
 * The client and model pairs known to hear an MCP `audio` block. Both halves
 * matter: most clients drop the block, whatever the model can do. How to test a
 * new pair is in `dev/clients/audio-tool-results.md`.
 */
const HEARS_AUDIO: ReadonlySet<string> = new Set(["codex-code/gpt-6.3-astra"]);

/**
 * Whether a model hears the audio a tool returns.
 *
 * @param spec - The model to check
 * @param spec.provider - The eval provider, which is the client
 * @param spec.model - The model id
 * @returns True when the pair is known to
 */
export function hearsAudio({ provider, model }: ModelSpec): boolean {
  return HEARS_AUDIO.has(`${provider}/${model}`);
}
