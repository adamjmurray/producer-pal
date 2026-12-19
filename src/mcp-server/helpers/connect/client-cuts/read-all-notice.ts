// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { SKILLS_HEADER } from "#src/skills/drivers.ts";
import { type CallLiveApiFunction } from "../../../create-mcp-server.ts";
import { type McpResponse } from "../../../max-api-adapter.ts";
import { type WrappedCallLiveApi } from "../connect-append.ts";

// Many clients cut a long tool result or save it to a file and show the model
// only part of it (Antigravity, Mistral Vibe, Claude Code without our _meta).
// A model told up front how long the result is, and to read all of it, reads
// the saved file to the end. It goes just above the Skills: a client that keeps
// only the start of the result still shows it.

/** Results longer than this get the notice: the smallest cut we have seen. */
export const READ_ALL_MIN_CHARS = 16_000;

/**
 * Wrap a callLiveApi so a long ppal-connect result says, just above the Skills,
 * how long it is and to read all of it. Compose it OUTERMOST, so it measures
 * the whole result.
 *
 * @param inner - The underlying callLiveApi to wrap
 * @param getSkip - True when the call already gets its own fix (Codex code
 *   mode, whose cut no reading can recover)
 * @returns A callLiveApi that adds the notice to long ppal-connect results
 */
export function withReadAllNotice(
  inner: CallLiveApiFunction,
  getSkip: () => boolean,
): WrappedCallLiveApi {
  return async (tool, args, overrides) => {
    const result = (await inner(tool, args, overrides)) as McpResponse;

    if (tool === "ppal-connect" && !result.isError && !getSkip()) {
      addNotice(result);
    }

    return result;
  };
}

/**
 * Insert the notice before the Skills block, when the result is long enough to
 * need it.
 *
 * @param result - A successful ppal-connect result, changed in place
 */
function addNotice(result: McpResponse): void {
  const chars = result.content.reduce((sum, c) => sum + c.text.length, 0);
  const skillsIndex = result.content.findIndex((c) =>
    c.text.startsWith(SKILLS_HEADER),
  );

  if (chars <= READ_ALL_MIN_CHARS || skillsIndex < 0) {
    return;
  }

  const thousands = Math.round(chars / 1000).toLocaleString("en-US");

  result.content.splice(skillsIndex, 0, {
    type: "text",
    text:
      `This result is about ${thousands},000 characters and ends with what to do next. ` +
      "If your client cut it or saved it to a file, read all of it before you reply.",
  });
}
