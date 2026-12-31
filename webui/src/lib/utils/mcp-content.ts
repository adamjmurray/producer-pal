// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import {
  audioNotPassedNote,
  replaceAudioBlocks,
} from "#src/shared/mcp-responses";

type McpContent = Array<{ type: string; text?: string }>;

/**
 * Extract and join text content from an MCP content array, dropping non-text
 * items (images, etc.) except audio, which becomes a note. Shared by the chat
 * tool bridge and both voice bridges, which all flatten MCP results the same
 * way.
 *
 * @param content - MCP content items
 * @returns Concatenated text from all text content items
 */
export function extractMcpText(content: McpContent): string {
  return withoutAudio(content)
    .filter((c): c is { type: "text"; text: string } => c.type === "text")
    .map((c) => c.text)
    .join("\n");
}

/**
 * Swap audio blocks for a short note: the chat can't pass audio to models yet,
 * and the base64 would fill the context.
 *
 * @param content - MCP content items
 * @returns The items, with no audio data
 */
export function withoutAudio(content: McpContent): McpContent {
  return replaceAudioBlocks(content, audioNotPassedNote);
}
