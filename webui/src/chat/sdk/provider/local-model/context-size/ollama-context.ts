// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Context-size copies of Ollama models. Ollama's OpenAI-compatible `/v1`
 * ignores a context size in the request, so the size goes on a copy
 * (`contextModelName`) that is chatted with instead. Copies share the model's
 * files, so creating one again is harmless.
 */

// A `LocalServerCall` (local-server-request.ts), declared here because the eval
// scripts can't resolve the import and these files must run in them as they are.
type LocalServerCall = (
  path: string,
  body?: unknown,
  timeoutMs?: number,
) => Promise<{ ok: boolean; json?: Record<string, unknown>; error: string }>;

const CREATE_TIMEOUT_MS = 60_000;

/**
 * Read a model's maximum context length.
 *
 * @param call - Calls Ollama
 * @param modelId - Installed model id; a bare id means `:latest`
 * @returns The maximum, or undefined when the server doesn't report one
 * @throws Error when the model isn't installed or the server can't be reached
 */
export async function readOllamaMaxContext(
  call: LocalServerCall,
  modelId: string,
): Promise<number | undefined> {
  const show = await call("/api/show", { model: modelId });

  if (!show.ok) {
    throw new Error(`Model "${modelId}" not found on Ollama: ${show.error}`);
  }

  return maxContext(show);
}

/**
 * Make sure a copy of an installed Ollama model with the given context size
 * exists. The model is checked first (`/api/show` fails for one that isn't
 * installed), because `/api/create` would otherwise download `from`.
 *
 * @param call - Calls Ollama
 * @param modelId - Base model id; a bare id means `:latest`
 * @param numCtx - Context size in tokens
 * @param copy - The copy's name (`contextModelName(modelId, numCtx)`)
 * @returns The copy's model id, ready to use through `/v1`
 * @throws Error when the model is missing, the size exceeds the model's
 *   maximum, or the copy can't be created
 */
export async function createOllamaContextModel(
  call: LocalServerCall,
  modelId: string,
  numCtx: number,
  copy: string,
): Promise<string> {
  const max = await readOllamaMaxContext(call, modelId);

  if (max != null && numCtx > max) {
    throw new Error(
      `${numCtx} tokens is more than "${modelId}" supports (${max}).`,
    );
  }

  const create = await call(
    "/api/create",
    {
      model: copy,
      from: modelId,
      parameters: { num_ctx: numCtx },
      stream: false,
    },
    CREATE_TIMEOUT_MS,
  );

  if (!create.ok || create.json?.status !== "success") {
    throw new Error(
      `Couldn't create "${copy}" from "${modelId}": ${create.error}`,
    );
  }

  return copy;
}

function maxContext(show: {
  json?: Record<string, unknown>;
}): number | undefined {
  const info = show.json?.model_info;

  if (info == null || typeof info !== "object") {
    return undefined;
  }

  const entry = Object.entries(info).find(([key]) =>
    key.endsWith(".context_length"),
  );

  return typeof entry?.[1] === "number" ? entry[1] : undefined;
}
