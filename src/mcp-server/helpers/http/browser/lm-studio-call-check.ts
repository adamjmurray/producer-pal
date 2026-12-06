// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// The relay passes LM Studio's load and unload only in the shape the chat UI
// sends them, and a load only for a model LM Studio lists, within its limit.

import {
  isName,
  MAX_UNKNOWN_CONTEXT,
  parseObject,
} from "./ollama-create-check.ts";

export interface LmStudioLoad {
  model: string;
  contextLength: number;
}

/**
 * @param text - The load request body
 * @returns Exactly `model` and `context_length`, or why it was refused
 */
export function parseLmStudioLoad(text: string): LmStudioLoad | string {
  const body = parseObject(text);
  const keys = Object.keys(body ?? {}).toSorted();

  if (
    body == null ||
    keys.join() !== "context_length,model" ||
    !isName(body.model) ||
    typeof body.context_length !== "number" ||
    !Number.isSafeInteger(body.context_length) ||
    body.context_length < 1
  ) {
    return "Send model and a whole number context_length, and nothing else.";
  }

  return { model: body.model, contextLength: body.context_length };
}

/**
 * @param text - The unload request body
 * @returns The instance id, or why the body was refused
 */
export function parseLmStudioUnload(
  text: string,
): { instanceId: string } | string {
  const body = parseObject(text);

  if (
    body == null ||
    Object.keys(body).join() !== "instance_id" ||
    !isName(body.instance_id)
  ) {
    return "Send instance_id, and nothing else.";
  }

  return { instanceId: body.instance_id };
}

/**
 * Check a load against what LM Studio lists.
 *
 * @param load - A checked load request
 * @param listed - The `models` array of LM Studio's /api/v1/models
 * @returns Why the load is refused, or undefined when it's fine
 */
export function refuseLmStudioLoad(
  load: LmStudioLoad,
  listed: unknown[],
): string | undefined {
  const entry = (listed as Record<string, unknown>[]).find((m) =>
    namesModel(m, load.model),
  );

  if (entry == null) {
    return `${load.model} isn't in LM Studio's model list, and the relay doesn't download models.`;
  }

  const max =
    typeof entry.max_context_length === "number" && entry.max_context_length > 0
      ? entry.max_context_length
      : MAX_UNKNOWN_CONTEXT;

  return load.contextLength > max
    ? `${load.contextLength} tokens is more than ${load.model} supports (${max}).`
    : undefined;
}

// A model's key, or `key@variant` for one of its variants.
function namesModel(entry: Record<string, unknown>, model: string): boolean {
  const key = entry.key;

  if (typeof key !== "string") {
    return false;
  }

  if (key === model) {
    return true;
  }

  const variants = Array.isArray(entry.variants) ? entry.variants : [];

  return variants.some(
    (v) => typeof v === "string" && (v === model || `${key}@${v}` === model),
  );
}
