// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { type ModelMessage } from "ai";
import {
  resetConfig,
  setConfig,
  useScratchConfig,
} from "#evals/shared/config.ts";
import {
  readSavedConversation,
  type SavedConversation,
  writeSavedConversation,
} from "./saved-conversation.ts";
import { type ChatOptions } from "#evals/chat/shared/types.ts";

/** What `runChat` needs to continue a saved conversation. */
export interface ChatResume {
  messages: ModelMessage[];
  /** Writes the longer conversation back, so the next --resume continues it. */
  save: (messages: ModelMessage[]) => Promise<void>;
}

/** The chat flags a saved conversation fills in when they weren't given. */
interface ResumableFlags {
  model?: string | boolean;
  baseUrl?: string;
  instructions?: string;
  thinking?: ChatOptions["thinking"];
  outputTokens?: number;
}

/**
 * Load a saved eval conversation and fill in the flags it recorded (model,
 * local server, instructions, thinking, output cap) that weren't given.
 *
 * @param path - The conversation file an eval run printed
 * @param flags - The chat flags, filled in place
 * @returns The conversation
 */
export async function resumeConversation(
  path: string,
  flags: ResumableFlags,
): Promise<SavedConversation> {
  const saved = await readSavedConversation(path);

  if (typeof flags.model !== "string" || flags.model === "") {
    flags.model = `${saved.provider}/${saved.model}`;
  }

  flags.baseUrl ??= saved.baseUrl;
  flags.instructions ??= saved.instructions;
  flags.thinking ??= saved.thinking;
  flags.outputTokens ??= saved.outputTokens;

  return saved;
}

/**
 * Run a resumed chat on the server config the trial had, in a scratch config
 * folder as in an eval, then reset the server.
 *
 * @param path - The conversation file, rewritten after each turn
 * @param saved - The loaded conversation
 * @param chat - Runs the chat
 */
export async function withTrialConfig(
  path: string,
  saved: SavedConversation,
  chat: (resume: ChatResume) => Promise<void>,
): Promise<void> {
  await setConfig(saved.config);
  await useScratchConfig();

  try {
    await chat({
      messages: saved.messages,
      save: (messages) => writeSavedConversation(path, { ...saved, messages }),
    });
  } finally {
    await resetConfig();
  }
}
