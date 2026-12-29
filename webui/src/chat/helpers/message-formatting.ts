// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Shared utilities for message formatters.
 */
import { type UIMessage, type UIPart } from "#webui/types/messages";

/**
 * Mark the last thought part as open if it exists.
 * Used to show activity indicator on the most recent thinking.
 * @param messages - Messages array to modify
 */
export function markLastThoughtAsOpen(messages: UIMessage[]): void {
  const lastMessage = messages.at(-1);

  if (!lastMessage) {
    return;
  }

  const lastPart = lastMessage.parts.at(-1);

  if (lastPart?.type === "thought") {
    lastPart.isOpen = true;
  }
}

/**
 * Safely parse tool call arguments JSON, returning empty object on failure.
 * Prevents formatter crashes on malformed arguments from non-standard providers.
 * @param argsString - JSON string of tool arguments
 * @returns Parsed args object, or empty object if parsing fails
 */
export function safeParseToolArgs(
  argsString: string | undefined | null,
): Record<string, unknown> {
  if (!argsString) {
    return {};
  }

  try {
    return JSON.parse(argsString) as Record<string, unknown>;
  } catch {
    return {};
  }
}

/**
 * Add text content to parts, merging with previous text part if consecutive
 * @param parts - Parts array to modify
 * @param content - Text content to add
 */
export function addTextContent(parts: UIPart[], content: string): void {
  if (!content) {
    return;
  }

  const lastPart = parts.at(-1);

  if (lastPart?.type === "text") {
    lastPart.content += content;
  } else {
    parts.push({ type: "text", content });
  }
}

/**
 * Concatenate a user message's text as shown on screen.
 * @param message - User message to format
 * @returns Concatenated text content
 */
export function formatUserContent(message: UIMessage): string {
  return message.parts
    .map((part) => ("content" in part ? part.content : ""))
    .join("");
}

/**
 * Whether a message is a compaction summary. It has the user role, but the user
 * didn't write it.
 * @param message - UI message
 * @returns True for a compaction summary
 */
export function isCompactionMessage(message: UIMessage): boolean {
  return message.parts.some((part) => part.type === "compaction");
}
