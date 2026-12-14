// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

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
 * The most text one part of the connect result carries for a Codex call (see
 * paged-connect.ts). The Skills run about 4 characters a token, so this
 * stays well under the cut with the cell's own wrapping added.
 */
export const CODEX_PART_MAX_CHARS = 24_000;
