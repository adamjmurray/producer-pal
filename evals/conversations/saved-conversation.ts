// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { type ModelMessage } from "ai";
import { type ConfigOptions } from "#evals/shared/config.ts";
import { type ThinkingLevel } from "#evals/chat/shared/types.ts";
import { type AgentCliSessionRef } from "#evals/chat/agent-cli/agent-cli-session.ts";
import { type EvalProvider } from "#evals/scenarios/types.ts";

/** A trial's conversation, saved so `scripts/chat --resume` can continue it. */
export interface SavedConversation {
  version: 1;
  provider: EvalProvider;
  model: string;
  /** The local server the trial used, when the provider is `local` */
  baseUrl?: string;
  /** The system instructions; "" for none, as `chat -i ""`. Absent in an old
   *  file, or an agent-CLI trial that ran on the CLI's own prompt: either
   *  resumes on the default. */
  instructions?: string;
  thinking?: ThinkingLevel;
  outputTokens?: number;
  /** The scenario that ran, so a resume can answer tools as it did (its
   *  `toolOverrides` are code, which a file can't hold) */
  scenarioId?: string;
  /** Server config the trial ran with (notation, tools, small model mode) */
  config: ConfigOptions;
  /** True when the trial had sample audio on, which goes by request header
   *  rather than `config` */
  sampleAudio?: boolean;
  /** The conversation, on an AI SDK provider */
  messages?: ModelMessage[];
  /** The CLI's own session, on an agent CLI, which keeps the conversation */
  agentSession?: AgentCliSessionRef;
}

/**
 * Read a saved conversation.
 *
 * @param path - The file `writeSavedConversation` wrote
 * @returns The conversation
 */
export async function readSavedConversation(
  path: string,
): Promise<SavedConversation> {
  const saved = JSON.parse(
    await readFile(path, "utf8"),
  ) as Partial<SavedConversation> | null;

  if (
    saved?.version !== 1 ||
    (!Array.isArray(saved.messages) && !isSessionRef(saved.agentSession))
  ) {
    throw new Error(`${path} is not a saved eval conversation`);
  }

  return saved as SavedConversation;
}

/**
 * Write a conversation, creating its folder.
 *
 * @param path - Where to write it
 * @param conversation - The conversation
 */
export async function writeSavedConversation(
  path: string,
  conversation: SavedConversation,
): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(conversation, null, 2)}\n`);
}

function isSessionRef(ref: AgentCliSessionRef | undefined): boolean {
  return (
    typeof ref?.sessionId === "string" && typeof ref.sessionDir === "string"
  );
}
