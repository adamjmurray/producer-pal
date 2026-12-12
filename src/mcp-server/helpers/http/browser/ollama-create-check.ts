// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Ollama's /api/create downloads `from` when it isn't installed. The relay
// only lets through the one create the chat UI makes: a context-size copy of
// an installed model.

import { contextModelName } from "#src/shared/config.ts";

const FIELDS = ["model", "from", "parameters", "stream"];
const MAX_NAME_LENGTH = 200;

/** The most a context size may be when the server doesn't say a model's own. */
export const MAX_UNKNOWN_CONTEXT = 1_048_576;

export interface OllamaCreate {
  model: string;
  from: string;
  numCtx: number;
}

/**
 * Check a create request has exactly the shape and copy name the chat UI
 * sends, so nothing else gets through to Ollama.
 *
 * @param text - The request body
 * @returns The request, or why it was refused
 */
export function parseOllamaCreate(text: string): OllamaCreate | string {
  const body = parseObject(text);

  if (body == null) {
    return "The body must be a JSON object.";
  }

  if (!Object.keys(body).every((key) => FIELDS.includes(key))) {
    return `Only ${FIELDS.join(", ")} are allowed.`;
  }

  const { model, from, parameters, stream } = body;
  const params = parameters as Record<string, unknown> | null;
  const numCtx = params?.num_ctx;

  if (
    !isName(model) ||
    !isName(from) ||
    stream !== false ||
    params == null ||
    typeof params !== "object" ||
    Object.keys(params).join() !== "num_ctx" ||
    typeof numCtx !== "number" ||
    !Number.isSafeInteger(numCtx) ||
    numCtx < 1
  ) {
    return "Send model, from, parameters.num_ctx and stream: false.";
  }

  if (model !== contextModelName(from, numCtx)) {
    return `The model must be named ${contextModelName(from, numCtx)}.`;
  }

  return { model, from, numCtx };
}

/**
 * @param installed - Names from Ollama's /api/tags
 * @param from - The model to copy; a bare name means `:latest`
 * @returns Whether Ollama has it (so a create can't download it)
 */
export function isInstalled(installed: string[], from: string): boolean {
  return installed.includes(from) || installed.includes(`${from}:latest`);
}

/**
 * @param create - A checked create request
 * @returns The body to send Ollama: only the checked fields
 */
export function ollamaCreateBody(create: OllamaCreate): string {
  return JSON.stringify({
    model: create.model,
    from: create.from,
    parameters: { num_ctx: create.numCtx },
    stream: false,
  });
}

/**
 * @param show - Ollama's /api/show reply
 * @returns The model's maximum context length, if the reply has one
 */
export function showMaxContext(
  show: Record<string, unknown>,
): number | undefined {
  const info = show.model_info;
  const entry =
    info != null && typeof info === "object"
      ? Object.entries(info).find(([key]) => key.endsWith(".context_length"))
      : undefined;

  return typeof entry?.[1] === "number" ? entry[1] : undefined;
}

/**
 * @param value - A request field
 * @returns Whether it is a non-empty name of reasonable length
 */
export function isName(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= MAX_NAME_LENGTH
  );
}

/**
 * @param text - A request body
 * @returns The body as a JSON object, or undefined when it isn't one
 */
export function parseObject(text: string): Record<string, unknown> | undefined {
  try {
    const parsed: unknown = JSON.parse(text);

    return parsed != null &&
      typeof parsed === "object" &&
      !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}
