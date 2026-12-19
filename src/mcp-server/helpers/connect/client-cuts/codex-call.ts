// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { type PartLimits } from "./paged-connect.ts";

/**
 * Whether a POST /mcp body is a tool call from Codex, which cuts a tool result
 * to about 10,000 tokens and so most of the Skills out of the connect result.
 * It cuts a call from a code-mode script cell and a direct call alike, and its
 * own settings don't stop the cut in the ChatGPT app, so every Codex call gets
 * the result in parts.
 *
 * Codex tags every call with `x-codex-turn-metadata`. That is undocumented: if
 * Codex drops it, this goes false and the result comes whole again, to be cut
 * as before.
 *
 * @param body - The JSON-RPC request body
 * @returns True for a tool call from Codex
 */
export function isCodexCall(body: unknown): boolean {
  const meta = (
    body as { params?: { _meta?: Record<string, unknown> } } | undefined
  )?.params?._meta;

  return meta?.["x-codex-turn-metadata"] != null;
}

/**
 * How much of the connect result one part carries for a Codex call (see
 * paged-connect.ts). Codex counts UTF-8 bytes at 4 a token, so its
 * 10,000-token cut is 40,000 bytes; the rest is room for the cell's wrapping.
 */
export const CODEX_PART_LIMITS: PartLimits = { skills: 24_000, fit: 38_000 };
