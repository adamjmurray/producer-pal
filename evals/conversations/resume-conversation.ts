// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type ModelMessage } from "ai";
import {
  getLiveApiEnabled,
  resetConfig,
  resetOnInterrupt,
  setConfig,
  useScratchConfig,
} from "#evals/shared/config.ts";
import {
  readSavedConversation,
  type SavedConversation,
  writeSavedConversation,
} from "./saved-conversation.ts";
import { startResumeToolOverrides } from "./resume-tool-overrides.ts";
import { type StatelessMcpServer } from "#src/mcp-server/helpers/http/stateless-mcp.ts";
import { type ChatOptions } from "#evals/chat/shared/types.ts";

/** What a chat needs to continue a saved conversation. */
export interface ChatResume {
  /** The AI SDK conversation; empty on an agent CLI, which keeps its own */
  messages: ModelMessage[];
  /** The MCP endpoint to use instead of the real one: the trial's tool-override
   *  proxy */
  mcpUrl?: string;
  /** Whether the trial had sample audio on */
  sampleAudio?: boolean;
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

  // The agent-CLI chat takes neither, and would warn that it ignored them.
  if (saved.agentSession == null) {
    flags.thinking ??= saved.thinking;
    flags.outputTokens ??= saved.outputTokens;
  }

  return saved;
}

/**
 * Run a resumed chat on the server config the trial had, in a scratch config
 * folder as in an eval, then reset the server on every way out: normal end,
 * error or Ctrl-C.
 *
 * The trial's project context is left out, and the reset keeps the open Set's
 * own: resume opens no Set, so either would overwrite the user's context, and
 * setting it also rewrites the backup file beside their .als. The Direct Live
 * API setting goes back to the user's own, which the trial's config changed.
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
  const { projectContext: _, ...trialConfig } = saved.config;
  const liveApiEnabled = await getLiveApiEnabled();
  const reset = (): Promise<void> =>
    resetConfig({ keepProjectContext: true, liveApiEnabled });
  let proxy: StatelessMcpServer | null = null;

  // Before the first change, so a Ctrl-C while applying it still resets.
  resetOnInterrupt(reset);

  try {
    await setConfig(trialConfig);
    await useScratchConfig();
    proxy = await startResumeToolOverrides(saved);
    await chat({
      messages: saved.messages ?? [],
      ...(proxy != null && { mcpUrl: proxy.url }),
      ...(saved.sampleAudio != null && { sampleAudio: saved.sampleAudio }),
      save: (messages) => writeSavedConversation(path, { ...saved, messages }),
    });
  } finally {
    // Reset first: a proxy that never closes must not keep the user's settings
    // from coming back.
    try {
      await reset();
    } finally {
      await closeQuietly(proxy);
    }
  }
}

async function closeQuietly(
  proxy: { close: () => Promise<void> } | null,
): Promise<void> {
  try {
    await proxy?.close();
  } catch {
    // Nothing left to serve
  }
}
