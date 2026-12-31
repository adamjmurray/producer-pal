// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { generateText, type LanguageModel } from "ai";
import { type ChatMessage } from "./types";

/**
 * System prompt for conversation compaction. Tuned for Producer Pal: preserve
 * musical intent and decisions over raw tool-result data (live state can be
 * re-read with tools), and keep concrete notation examples as written so a
 * small model keeps using the same dialect after compaction.
 */
export const COMPACTION_PROMPT = `You are compacting a conversation between a user and an AI music-composition assistant for Ableton Live, so it can continue under a smaller context window.

Write a dense summary that lets the assistant pick up exactly where it left off. Preserve:
- The user's musical goals and aesthetic direction.
- Concrete decisions: key, scale, tempo, time signature, track and clip names, arrangement structure.
- What has been built so far, and what is still pending or requested.
- Concrete examples of any notation or syntax the assistant used (e.g. bar|beat note strings), exactly as written — these teach the assistant the dialect to keep using.

The transcript may open with a summary of the earlier conversation. Carry everything still relevant in it forward: it is the only record of those turns.

The current Live Set state can always be re-read with the tools, so capture intent and decisions rather than copying large tool-result dumps. Write the summary as notes to your future self, not as a message to the user. Do not add any commentary before or after the summary.`;

const SUMMARIZE_INSTRUCTION =
  "Summarize the conversation transcript above following your instructions.";

/**
 * Summarize a slice of chat history into a single compaction summary string,
 * using the conversation's own model with no tools. The slice is rendered to a
 * plain-text transcript rather than replayed as structured turns, which
 * sidesteps provider role-ordering rules for arbitrary slices (e.g. one ending
 * on a tool result).
 * @param model - The conversation's language model
 * @param history - Chat messages to compact (oldest first)
 * @returns The compaction summary text, never empty
 * @throws Error when the model returns no summary text
 */
export async function summarizeHistory(
  model: LanguageModel,
  history: ChatMessage[],
): Promise<string> {
  const transcript = renderTranscript(history);
  const { text } = await generateText({
    model,
    instructions: COMPACTION_PROMPT,
    messages: [
      { role: "user", content: `${transcript}\n\n${SUMMARIZE_INSTRUCTION}` },
    ],
  });

  const summary = text.trim();

  // The model only sees the summary from here on, so an empty one would lose
  // the whole conversation. A thinking model can run out of room before it
  // writes any.
  if (!summary) {
    throw new Error(
      "The model returned an empty summary, so nothing was compacted. Try again, raise the model's context size, or start a new chat.",
    );
  }

  return summary;
}

/**
 * Render chat history to a plain-text transcript for summarization, including
 * tool calls and results so the summary reflects what the assistant actually
 * did. Starts at the most recent compaction summary: the turns before it are
 * already in that summary, and sending them again costs the context the
 * compaction is meant to save.
 * @param history - Chat messages to render (oldest first)
 * @returns Plain-text transcript
 */
export function renderTranscript(history: ChatMessage[]): string {
  const lines: string[] = [];
  const lastSummary = history.findLastIndex((msg) => msg.isCompactionSummary);

  for (const msg of lastSummary > 0 ? history.slice(lastSummary) : history) {
    if (msg.isError) {
      continue;
    }

    if (msg.isCompactionSummary) {
      lines.push(`SUMMARY OF THE EARLIER CONVERSATION: ${msg.content}`);
      continue;
    }

    if (msg.role === "user") {
      lines.push(`USER: ${attachedImagesNote(msg)}${msg.content}`);
      continue;
    }

    if (msg.content) {
      lines.push(`ASSISTANT: ${msg.content}`);
    }

    for (const call of msg.toolCalls ?? []) {
      lines.push(`ASSISTANT called ${call.name}(${JSON.stringify(call.args)})`);
    }

    for (const result of msg.toolResults ?? []) {
      const value =
        typeof result.result === "string"
          ? result.result
          : JSON.stringify(result.result);

      lines.push(`TOOL ${result.name} => ${value}`);
    }
  }

  return lines.join("\n");
}

/**
 * Note a user message's attachments for the transcript. The images themselves
 * can't go in plain text, so without this a "make it sound like this" turn
 * summarizes as a request with nothing attached.
 * @param msg - The user message
 * @returns The bracketed note, or an empty string when nothing was attached
 */
function attachedImagesNote(msg: ChatMessage): string {
  const count = msg.images?.length ?? 0;

  if (count === 0) {
    return "";
  }

  return `[${count} image${count === 1 ? "" : "s"} attached] `;
}
