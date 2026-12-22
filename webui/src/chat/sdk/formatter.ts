// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import {
  addTextContent,
  markLastThoughtAsOpen,
} from "#webui/chat/helpers/message-formatting";
import { type UIMessage, type UIPart } from "#webui/types/messages";
import { type ChatMessage } from "./types";

/**
 * Add reasoning content as a thought part.
 * @param reasoning - Reasoning text from the AI SDK
 * @param parts - Parts array to add to
 */
function addReasoning(reasoning: string | undefined, parts: UIPart[]): void {
  if (!reasoning) {
    return;
  }

  const lastPart = parts.at(-1);

  if (lastPart?.type === "thought") {
    lastPart.content += reasoning;
  } else {
    parts.push({ type: "thought", content: reasoning });
  }
}

/**
 * Add a user message's content to parts. Compaction summaries become a single
 * compaction part (rendered as a divider); normal user text becomes text,
 * preceded by an image part per attachment (the bubble shows thumbnails above
 * the text, matching what the model is sent).
 * @param msg - User message
 * @param parts - Parts array to add to
 */
function addUserParts(msg: ChatMessage, parts: UIPart[]): void {
  if (msg.isCompactionSummary) {
    parts.push({ type: "compaction", content: msg.content });

    return;
  }

  for (const image of msg.images ?? []) {
    parts.push({
      type: "image",
      mediaType: image.mediaType,
      data: image.data,
    });
  }

  addTextContent(parts, msg.content);
}

/**
 * Add tool calls matched with their results to parts.
 * @param msg - AI SDK message containing tool calls and results
 * @param parts - Parts array to add to
 */
function addToolParts(msg: ChatMessage, parts: UIPart[]): void {
  if (!msg.toolCalls) {
    return;
  }

  for (const tc of msg.toolCalls) {
    // Find matching result
    const result = msg.toolResults?.find((tr) => tr.id === tc.id);
    const resultStr = result ? JSON.stringify(result.result) : null;

    parts.push({
      type: "tool",
      id: tc.id,
      name: tc.name,
      args: tc.args,
      result: resultStr,
      isError: result?.isError ?? undefined,
      // A subagent call carries its worker transcript for the deep-dive tier.
      // Format it here (recursively) so the card renders it with the same
      // message components as the main chat. Workers can't spawn, so this never
      // recurses more than one level.
      ...(result?.subagentTranscript && {
        subagentMessages: formatChatMessages(result.subagentTranscript),
      }),
      ...(result?.subagentIndex != null && {
        subagentIndex: result.subagentIndex,
      }),
    });
  }
}

/**
 * Formats AI SDK messages into UI-friendly structure.
 *
 * Transformations applied:
 * 1. Maps user messages to UI format
 * 2. Maps assistant messages: reasoning → thought parts, text → text parts,
 *    tool calls + results → tool parts
 * 3. Merges consecutive assistant messages into single UI messages
 * 4. Tracks rawHistoryIndex for retry support
 * 5. Marks last thought as open for activity indicator
 *
 * @param history - Raw AI SDK message history
 * @returns Formatted messages for UI rendering
 */
export function formatChatMessages(history: ChatMessage[]): UIMessage[] {
  const messages: UIMessage[] = [];

  for (let rawIndex = 0; rawIndex < history.length; rawIndex++) {
    const msg = history[rawIndex];

    if (!msg) {
      continue;
    }

    const lastMessage = messages.at(-1);
    let currentMessage: UIMessage;

    // Merge consecutive assistant messages (but not error messages)
    if (
      lastMessage?.role === "model" &&
      msg.role === "assistant" &&
      !msg.isError
    ) {
      currentMessage = lastMessage;
      closeStepUsage(currentMessage);
    } else {
      currentMessage = {
        role: msg.role === "user" ? "user" : "model",
        parts: [],
        rawHistoryIndex: rawIndex,
        // Only a message that carries its own time shows one. Never "now": this
        // runs on every chunk and every restore.
        ...(msg.createdAt != null && { timestamp: msg.createdAt }),
      };
      messages.push(currentMessage);
    }

    if (msg.role === "user") {
      addUserParts(msg, currentMessage.parts);
    } else if (msg.isError) {
      currentMessage.parts.push({
        type: "error",
        content: msg.content,
        isError: true,
      });
    } else {
      // Assistant: reasoning first, then text, then tools
      addReasoning(msg.reasoning, currentMessage.parts);
      addTextContent(currentMessage.parts, msg.content);
      addToolParts(msg, currentMessage.parts);

      copyStepMetadata(msg, currentMessage);
    }
  }

  markLastThoughtAsOpen(messages);

  return messages;
}

/**
 * Copy a step's model id, usage and generation speed onto the UI message.
 * @param msg - The raw assistant message for this step
 * @param currentMessage - The UIMessage being built
 */
function copyStepMetadata(msg: ChatMessage, currentMessage: UIMessage): void {
  if (msg.responseModel) {
    currentMessage.responseModel = msg.responseModel;
  }

  if (!msg.usage) {
    return;
  }

  currentMessage.usage = msg.usage;

  // Timing belongs to the step its usage came from, so an untimed step has to
  // drop the previous step's rather than keep showing it.
  if (msg.timing) {
    currentMessage.timing = msg.timing;
  } else {
    delete currentMessage.timing;
  }
}

/**
 * When merging a new step into an existing message, capture the previous
 * step's usage as a step-usage part (shown between tool calls and follow-up text).
 * @param message - The UIMessage being merged into
 */
function closeStepUsage(message: UIMessage): void {
  if (!message.usage) {
    return;
  }

  if (!message.parts.some((p) => p.type === "tool")) {
    return;
  }

  message.parts.push({
    type: "step-usage",
    usage: message.usage,
    ...(message.timing && { timing: message.timing }),
  });
  message.usage = undefined;
  message.timing = undefined;
}
