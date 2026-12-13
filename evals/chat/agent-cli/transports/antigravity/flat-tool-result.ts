// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { WARNING_PREFIX } from "#src/shared/mcp-responses.ts";
import { type ToolCall } from "../../../shared/types.ts";

/**
 * Split a tool result that arrived as one string back into its parts.
 *
 * Antigravity joins an MCP result's content blocks with newlines, but grading
 * needs the payload alone, and the warnings and appended context apart from it.
 * This assumes what Producer Pal sends: a structured payload (JSON, or the
 * compact form with unquoted keys) is one line, and each warning is one line.
 * A multi-line text payload followed by context blocks can't be told apart, so
 * it stays whole.
 *
 * @param text - The joined result text
 * @returns The payload, plus any warnings and appended context
 */
export function splitFlatToolResult(
  text: string,
): Pick<ToolCall, "result" | "warnings" | "injectedBlocks"> {
  const lines = text.split("\n");
  const payloadLines = /^[[{]/.test(lines[0] ?? "") ? 1 : firstWarning(lines);
  const rest = lines.slice(payloadLines);
  const warnings = rest.filter((line) => line.startsWith(WARNING_PREFIX));
  const context = rest
    .filter((line) => !line.startsWith(WARNING_PREFIX))
    .join("\n");

  return {
    result: lines.slice(0, payloadLines).join("\n"),
    ...(warnings.length > 0 && { warnings }),
    ...(context !== "" && { injectedBlocks: [context] }),
  };
}

/**
 * @param lines - The result's lines
 * @returns The index of the first warning line, or the line count
 */
function firstWarning(lines: string[]): number {
  const index = lines.findIndex((line) => line.startsWith(WARNING_PREFIX));

  return index === -1 ? lines.length : index;
}
