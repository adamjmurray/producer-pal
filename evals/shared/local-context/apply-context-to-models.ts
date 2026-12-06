// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { type Command } from "commander";
import { type ModelSpec } from "#evals/shared/parse-model-arg.ts";
import { LOCAL_DEFAULT_BASE_URL } from "#evals/shared/provider-configs.ts";
import { contextModelName } from "#src/shared/config.ts";
import { errorMessage } from "#src/shared/error-message.ts";
import {
  detectLocalServer,
  localServerCall,
} from "#webui/chat/sdk/provider/local-model/context-size/local-server-request.ts";
import { ensureLmStudioContext } from "#webui/chat/sdk/provider/local-model/context-size/lm-studio-context.ts";
import { createOllamaContextModel } from "#webui/chat/sdk/provider/local-model/context-size/ollama-context.ts";
import { localServerRoot } from "#webui/chat/sdk/provider/local-model/local-server-root.ts";

/**
 * Point every `local/...` model at a copy (Ollama) or loaded instance (LM
 * Studio) with the given context size. Passing `--context` is consent to
 * reload an LM Studio model that's loaded at another size.
 *
 * @param specs - The run's models
 * @param tokens - Context size in tokens
 * @param baseUrl - Local server base URL
 * @param log - Where to say what was reloaded
 * @returns The models, in order, with local ones renamed to what to run
 * @throws Error when no model is local, the server is neither Ollama nor LM
 *   Studio, or a model can't be set up
 */
export async function applyContextToModels(
  specs: ModelSpec[],
  tokens: number,
  baseUrl: string,
  log: (line: string) => void = (line) => console.error(line),
): Promise<ModelSpec[]> {
  if (!specs.some((spec) => spec.provider === "local")) {
    throw new Error(
      "--context needs a local/... model; it only applies to local models.",
    );
  }

  const root = localServerRoot(baseUrl);
  const server = await detectLocalServer(root);
  const done = new Map<string, string>();
  const result: ModelSpec[] = [];

  for (const spec of specs) {
    if (spec.provider !== "local") {
      result.push(spec);
      continue;
    }

    let target = done.get(spec.model);

    if (target == null) {
      target =
        server === "ollama"
          ? await createOllamaContextModel(
              localServerCall("Ollama", root),
              spec.model,
              tokens,
              contextModelName(spec.model, tokens),
            )
          : await useLmStudioInstance(root, spec.model, tokens, log);
      done.set(spec.model, target);
    }

    result.push({ ...spec, model: target });
  }

  return result;
}

async function useLmStudioInstance(
  root: string,
  model: string,
  tokens: number,
  log: (line: string) => void,
): Promise<string> {
  const { instanceId, loaded, reloaded } = await ensureLmStudioContext(
    localServerCall("LM Studio", root),
    model,
    tokens,
  );

  if (loaded) {
    log(
      `${reloaded ? "Reloaded" : "Loaded"} ${model} in LM Studio at ${tokens} tokens (${instanceId}).`,
    );
  }

  return instanceId;
}

/**
 * Apply `--context` to the local provider's server, reporting a failure as a
 * CLI usage error. Does not return on failure — commander exits.
 *
 * @param program - The commander program the option came from
 * @param specs - The run's models
 * @param numCtx - Context size in tokens
 * @returns The models with local ones renamed to their copy
 */
export async function applyContextOrExit(
  program: Command,
  specs: ModelSpec[],
  numCtx: number,
): Promise<ModelSpec[]> {
  try {
    return await applyContextToModels(
      specs,
      numCtx,
      process.env.LOCAL_BASE_URL ?? LOCAL_DEFAULT_BASE_URL,
    );
  } catch (error) {
    return program.error(errorMessage(error));
  }
}
