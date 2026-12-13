// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/** Where the fix is spelled out for the user. */
const CODEX_FIX_URL =
  "https://producer-pal.org/support/troubleshooting#codex-misses-parts-of-the-skills";

/**
 * Whether a POST /mcp body is a tool call from Codex's code mode, which cuts a
 * script cell's output to about 10,000 tokens and so most of the Skills out of
 * the connect result.
 *
 * Codex tags every call with `x-codex-turn-metadata`, and a call made from a
 * code-mode script cell gets an `exec-` call id (a direct call gets `call_`).
 * Both are undocumented: if Codex changes them, this goes false and the
 * connect result stops asking for the fix, which is harmless.
 *
 * @param body - The JSON-RPC request body
 * @returns True for a Codex code-mode tool call
 */
export function isCodexCodeModeCall(body: unknown): boolean {
  const meta = (
    body as { params?: { _meta?: Record<string, unknown> } } | undefined
  )?.params?._meta;

  return (
    meta?.["x-codex-turn-metadata"] != null &&
    typeof meta.callId === "string" &&
    meta.callId.startsWith("exec-")
  );
}

/**
 * The connect next step for a Codex code-mode call. It has to be the next step
 * itself: Luna ignored the same text as a block of its own, before the Skills
 * or after the next step. Codex keeps the end of a cut result, so this arrives.
 */
export const CODEX_CODE_MODE_NEXT_STEP =
  "Report the connection status and Live Set overview to the user. Then tell " +
  "them Codex cut this result (its code mode keeps about 10,000 tokens), so " +
  "you are missing most of the Producer Pal Skills, and that to fix it they " +
  'add `omit_tools_from = ["code_mode"]` under the Producer Pal server in ' +
  "~/.codex/config.toml and `output_token_limit = 50000` under its " +
  "`tools.ppal-connect` table, then restart Codex and start a new chat " +
  `(guide: ${CODEX_FIX_URL}). Then wait for their instructions.`;
