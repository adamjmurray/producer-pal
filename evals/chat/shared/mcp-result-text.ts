// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Shared unwrapping of MCP tool results into display text, so every eval
 * transport shows (and grades) the same string for the same tool call.
 *
 * A Producer Pal result is the payload in block 0 followed by one block per
 * relayed `console.warn` (see `src/mcp-server/max-api-adapter.ts`). The two are
 * read separately on purpose: the payload has to stay parseable on its own —
 * scenario assertions run `parseToolResult` over it — so warnings are collected
 * as their own list rather than concatenated onto the end of it.
 */

import {
  getWarningTexts,
  replaceAudioBlocks,
  WARNING_PREFIX,
} from "#src/shared/mcp-responses.ts";

/**
 * Extract the payload (first text block) from an MCP tool result.
 *
 * Accepts both shapes the transports see: the AI SDK hands over `result.content`
 * (a bare array of content blocks) while the Codex CLI reports the whole
 * envelope (`{ content: [...] }`).
 *
 * @param value - Raw MCP result, or its content array
 * @returns The first text block, or "" when the value carries none
 */
export function mcpResultText(value: unknown): string {
  const first = contentBlocks(value)[0];

  return typeof first?.text === "string" ? first.text : "";
}

/**
 * Extract the relayed `WARNING:` blocks from an MCP tool result.
 *
 * `console.warn` is the project's warn-and-skip signal — an update tool that
 * refuses an operation says so here and nowhere else — so an eval that grades
 * whether the engine accepted a call has to read these, not just the payload.
 *
 * @param value - Raw MCP result, or its content array
 * @returns Every `WARNING:`-prefixed text block, in order; empty when there are none
 */
export function mcpResultWarnings(value: unknown): string[] {
  return getWarningTexts(contentBlocks(value));
}

/**
 * Extract the context blocks a tool appended after its payload.
 *
 * `ppal-connect` returns the skills, global context, memory index and next-step
 * prompt as extra text blocks. The model reads all of them, so a transcript
 * that keeps only block 0 cannot show whether the model was given what it
 * needed - a context bug hid behind exactly that for eight days.
 *
 * @param value - Raw MCP result, or its content array
 * @returns Every text block after the payload that is not a relayed warning
 */
export function mcpResultInjectedBlocks(value: unknown): string[] {
  return contentBlocks(value)
    .slice(1)
    .map((block) => block.text)
    .filter(
      (text): text is string =>
        typeof text === "string" &&
        text.length > 0 &&
        !text.startsWith(WARNING_PREFIX),
    );
}

/**
 * What a recorded tool call keeps beside its payload: the relayed warnings and
 * the injected context blocks, each present only when non-empty. Every path
 * that records a tool result spreads this, so a real call and a seeded one
 * record the same thing.
 *
 * @param value - Raw MCP result, or its content array
 * @returns `warnings` and `injectedBlocks`, left out when empty
 */
export function mcpResultExtras(value: unknown): {
  warnings?: string[];
  injectedBlocks?: string[];
} {
  const warnings = mcpResultWarnings(value);
  const injectedBlocks = mcpResultInjectedBlocks(value);

  return {
    ...(warnings.length > 0 && { warnings }),
    ...(injectedBlocks.length > 0 && { injectedBlocks }),
  };
}

/**
 * Normalize either accepted shape down to the content-block array.
 *
 * @param value - Raw MCP result, or its content array
 * @returns The content blocks, or [] when the value carries none
 */
function contentBlocks(value: unknown): Array<{ text?: unknown }> {
  const blocks = Array.isArray(value)
    ? value
    : (value as { content?: unknown } | null | undefined)?.content;

  // An audio block is recorded as a marker, never as its base64.
  return Array.isArray(blocks)
    ? replaceAudioBlocks(
        blocks as Array<{ type?: unknown; text?: unknown }>,
        (mimeType) => `[${mimeType} block]`,
      )
    : [];
}
