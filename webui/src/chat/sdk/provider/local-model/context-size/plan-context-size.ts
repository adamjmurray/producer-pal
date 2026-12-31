// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import {
  loadLmStudioContext,
  planLmStudioContext,
  readLmStudioModels,
} from "#webui/chat/sdk/provider/local-model/context-size/lm-studio-context";
import { contextModelName } from "#src/shared/config";
import { localServerCall } from "#webui/chat/sdk/provider/local-model/context-size/local-server-request";
import { createOllamaContextModel } from "#webui/chat/sdk/provider/local-model/context-size/ollama-context";
import {
  type LocalProvider,
  localServerRootFor,
} from "#webui/chat/sdk/provider/local-model/local-model-catalog";

/** What setting a context size takes. */
export type ContextPlan =
  /** Nothing to do: the model is already set up that way. */
  | { kind: "nothing"; message: string }
  /** Something to run, after the user agrees when `confirm` is set. */
  | {
      kind: "action";
      /** Asked before running; absent when nothing in use can be affected */
      confirm?: { text: string; button: "Load" | "Reload" };
      /** Shown while it runs, until the first step reports */
      start: string;
      /** Runs it, reporting steps; resolves to the message for when it's done */
      run: (onStep: (message: string) => void) => Promise<string>;
    };

/**
 * Work out what it takes to give a local model a context size, without
 * changing anything on the server. Calls go through the relay on a page
 * opened from another device.
 *
 * @param provider - Local provider
 * @param baseUrl - The provider's URL setting
 * @param model - The model setting
 * @param tokens - Context size in tokens
 * @returns The plan
 * @throws Error naming the problem: bad URL, server can't be reached, unknown
 *   model, or a size above the model's maximum
 */
export async function planContextSize(
  provider: LocalProvider,
  baseUrl: string | undefined,
  model: string,
  tokens: number,
): Promise<ContextPlan> {
  const root = localServerRootFor(provider, baseUrl);

  if (root == null) {
    throw new Error("The URL isn't valid.");
  }

  return provider === "lmstudio"
    ? await planLmStudio(root, model, tokens)
    : planOllama(root, model, tokens);
}

async function planLmStudio(
  root: string,
  model: string,
  tokens: number,
): Promise<ContextPlan> {
  const call = localServerCall("LM Studio", root);
  const plan = planLmStudioContext(
    await readLmStudioModels(call),
    model,
    tokens,
  );

  if (plan.kind === "use") {
    return {
      kind: "nothing",
      message: `${model} is already loaded at ${tokens} tokens.`,
    };
  }

  const reloads = plan.unload.length > 0;

  return {
    kind: "action",
    // Ask even when nothing is listed as loaded: LM Studio can list a loaded
    // model as unloaded, and loading it again may start a second copy.
    confirm: reloads
      ? {
          text: `This reloads ${model} at ${tokens} tokens. Anything else using it is affected.`,
          button: "Reload",
        }
      : {
          text: `${model} is listed as not loaded, but that can be wrong. Check Bionic / LM Studio first, and unload the model there if it's loaded: loading it again may start a second copy and use more memory.`,
          button: "Load",
        },
    start: reloads
      ? `Reloading ${model} at ${tokens} tokens...`
      : `Loading ${model} at ${tokens} tokens...`,
    run: async (onStep) => {
      await loadLmStudioContext(call, plan, tokens, onStep);

      return `${model} is loaded at ${tokens} tokens.`;
    },
  };
}

function planOllama(root: string, model: string, tokens: number): ContextPlan {
  return {
    kind: "action",
    start: `Making a copy of ${model} at ${tokens} tokens...`,
    run: async () => {
      const copy = await createOllamaContextModel(
        localServerCall("Ollama", root),
        model,
        tokens,
        contextModelName(model, tokens),
      );

      return `Ready: ${copy} exists. Save to use it in new conversations.`;
    },
  };
}
