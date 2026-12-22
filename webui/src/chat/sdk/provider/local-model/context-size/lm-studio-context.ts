// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Set a model's context size in LM Studio. A model is loaded at one size, and
 * loading an already-loaded model starts a second instance instead of
 * replacing it, so a different size means unloading first.
 */

// A `LocalServerCall` (local-server-request.ts), declared here because the eval
// scripts can't resolve the import and these files must run in them as they are.
type LocalServerCall = (
  path: string,
  body?: unknown,
  timeoutMs?: number,
) => Promise<{ ok: boolean; json?: Record<string, unknown>; error: string }>;

const UNLOAD_TIMEOUT_MS = 30_000;

// A big model takes a while to load.
const LOAD_TIMEOUT_MS = 5 * 60_000;

export interface LmStudioInstance {
  id: string;
  /** Context length it's loaded with, when the server says */
  contextLength?: number;
}

export interface LmStudioModel {
  key: string;
  /** The most it can be loaded with, when the server says */
  maxContextLength?: number;
  instances: LmStudioInstance[];
}

export type LmStudioContextPlan =
  /** Already loaded at the size: chat with this instance */
  | { kind: "use"; instanceId: string }
  /** Load it, after unloading these instances (none when it isn't loaded) */
  | { kind: "load"; key: string; unload: string[] };

/**
 * The id LM Studio lists a model under: the `@variant` suffix doesn't count.
 *
 * @param id - A model id, as chosen or as listed
 * @returns The comparable key
 */
export function lmStudioModelKey(id: string): string {
  return (id.trim().toLowerCase().split("@")[0] as string).trim();
}

/**
 * List the models LM Studio has downloaded, with what each is loaded as.
 *
 * @param call - Calls LM Studio
 * @returns The models
 * @throws Error when the server can't be reached or doesn't list models
 */
export async function readLmStudioModels(
  call: LocalServerCall,
): Promise<LmStudioModel[]> {
  const reply = await call("/api/v1/models");

  if (!reply.ok || !Array.isArray(reply.json?.models)) {
    throw new Error(
      `Couldn't read the model list from LM Studio: ${reply.error}`,
    );
  }

  return (reply.json.models as Record<string, unknown>[])
    .filter((m) => m.type == null || m.type === "llm")
    .map(toModel);
}

/**
 * Decide what it takes to run a model at a context size.
 *
 * @param models - What LM Studio lists
 * @param modelId - The model to run
 * @param tokens - Context size in tokens
 * @returns Use an instance already at that size, or load (unloading the rest)
 * @throws Error when the model isn't listed or the size is above its maximum
 */
export function planLmStudioContext(
  models: LmStudioModel[],
  modelId: string,
  tokens: number,
): LmStudioContextPlan {
  const wanted = lmStudioModelKey(modelId);
  const model = models.find((m) => lmStudioModelKey(m.key) === wanted);

  if (model == null) {
    throw new Error(`Model "${modelId}" isn't in LM Studio's model list.`);
  }

  if (model.maxContextLength != null && tokens > model.maxContextLength) {
    throw new Error(
      `${tokens} tokens is more than "${model.key}" supports (${model.maxContextLength}).`,
    );
  }

  const match = model.instances.find((i) => i.contextLength === tokens);

  return match != null
    ? { kind: "use", instanceId: match.id }
    : {
        kind: "load",
        key: model.key,
        unload: model.instances.map((i) => i.id),
      };
}

/**
 * Carry out a "load" plan: unload the instances, then load the model at the
 * size.
 *
 * @param call - Calls LM Studio
 * @param plan - The load plan
 * @param tokens - Context size in tokens
 * @param onStep - Told what is happening, for progress
 * @returns The new instance's id
 * @throws Error when an unload or the load fails. A failed load after an unload
 *   says the model is no longer loaded.
 */
export async function loadLmStudioContext(
  call: LocalServerCall,
  plan: Extract<LmStudioContextPlan, { kind: "load" }>,
  tokens: number,
  onStep?: (message: string) => void,
): Promise<string> {
  const done: string[] = [];

  for (const id of plan.unload) {
    onStep?.(`Unloading ${id}...`);

    try {
      await unloadInstance(call, id);
    } catch (error) {
      const already =
        done.length > 0 ? ` Already unloaded: ${done.join(", ")}.` : "";

      throw new Error(`${(error as Error).message}${already}`, {
        cause: error,
      });
    }

    done.push(id);
  }

  const verb = plan.unload.length > 0 ? "Reloading" : "Loading";

  onStep?.(`${verb} ${plan.key} at ${tokens} tokens...`);

  const load = await call(
    "/api/v1/models/load",
    { model: plan.key, context_length: tokens },
    LOAD_TIMEOUT_MS,
  );
  const instanceId = load.json?.instance_id;

  if (!load.ok || typeof instanceId !== "string") {
    const unloaded =
      plan.unload.length > 0
        ? " (It was unloaded first, so it isn't loaded now.)"
        : "";

    throw new Error(
      `Couldn't load "${plan.key}" at ${tokens} tokens: ${load.error}${unloaded}`,
    );
  }

  return instanceId;
}

/**
 * Run a model at a context size, reloading it if it's loaded at another.
 * Callers that need consent first use {@link planLmStudioContext}.
 *
 * @param call - Calls LM Studio
 * @param modelId - The model to run
 * @param tokens - Context size in tokens
 * @param onStep - Told what is happening, for progress
 * @returns The instance to chat with, whether it was just (re)loaded, and
 *   whether that replaced instances loaded at another size
 * @throws Error when the model is unknown, the size is too big, or loading fails
 */
export async function ensureLmStudioContext(
  call: LocalServerCall,
  modelId: string,
  tokens: number,
  onStep?: (message: string) => void,
): Promise<{ instanceId: string; loaded: boolean; reloaded: boolean }> {
  const plan = planLmStudioContext(
    await readLmStudioModels(call),
    modelId,
    tokens,
  );

  if (plan.kind === "use") {
    return { instanceId: plan.instanceId, loaded: false, reloaded: false };
  }

  return {
    instanceId: await loadLmStudioContext(call, plan, tokens, onStep),
    loaded: true,
    reloaded: plan.unload.length > 0,
  };
}

async function unloadInstance(
  call: LocalServerCall,
  id: string,
): Promise<void> {
  const reply = await call(
    "/api/v1/models/unload",
    { instance_id: id },
    UNLOAD_TIMEOUT_MS,
  );
  const error = reply.json?.error as { type?: unknown } | undefined;

  // Already gone is as good as unloaded.
  if (!reply.ok && error?.type !== "model_not_found") {
    throw new Error(`Couldn't unload "${id}": ${reply.error}`);
  }
}

function toModel(entry: Record<string, unknown>): LmStudioModel {
  const loaded = Array.isArray(entry.loaded_instances)
    ? (entry.loaded_instances as Record<string, unknown>[])
    : [];
  const max = entry.max_context_length;

  return {
    key: String(entry.key),
    ...(typeof max === "number" && max > 0 && { maxContextLength: max }),
    instances: loaded.map((instance) => {
      const length = (instance.config as { context_length?: unknown } | null)
        ?.context_length;

      return {
        id: String(instance.id),
        ...(typeof length === "number" && { contextLength: length }),
      };
    }),
  };
}
