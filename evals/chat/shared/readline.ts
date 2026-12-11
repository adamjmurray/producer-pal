// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { createInterface, type Interface } from "node:readline";
import { type MessageSource, type TurnResult } from "./types.ts";

/**
 * Create a readline interface for user input
 *
 * @returns Readline interface
 */
export function createReadline(): Interface {
  return createInterface({
    input: process.stdin,
    output: process.stdout,
  });
}

/**
 * Prompt user for input
 *
 * @param rl - Readline interface
 * @param prompt - Prompt text to display
 * @returns User input, or null once readline is closed
 */
export function question(
  rl: Interface,
  prompt: string,
): Promise<string | null> {
  // Ctrl-C at a terminal closes readline without answering and raises no
  // SIGINT. Answer null so the chat ends and its cleanup runs; a question left
  // pending lets the process exit without running any finally.
  return new Promise((resolve) => {
    const onClose = (): void => resolve(null);

    try {
      rl.question(prompt, (answer) => {
        rl.off("close", onClose);
        resolve(answer);
      });
    } catch (error) {
      // Already closed: Ctrl-C landed during the last turn.
      if ((error as { code?: string }).code === "ERR_USE_AFTER_CLOSE") {
        resolve(null);

        return;
      }

      throw error;
    }

    rl.once("close", onClose);
  });
}

/**
 * Check if input is an exit command
 *
 * @param input - User input to check
 * @returns True if input is an exit command
 */
export function isExitCommand(input: string): boolean {
  const trimmed = input.trim().toLowerCase();

  return trimmed === "exit" || trimmed === "quit" || trimmed === "bye";
}

export interface ChatLoopCallbacks<TSession> {
  sendMessage: (
    session: TSession,
    input: string,
    turnCount: number,
  ) => Promise<TurnResult>;
}

export interface ChatLoopConfig {
  once?: boolean;
}

/**
 * Run a chat loop with messages from a MessageSource
 *
 * @param session - Chat session context
 * @param messageSource - Source of messages (interactive, array, or file)
 * @param config - Loop configuration
 * @param callbacks - Callback functions for the loop
 */
export async function runChatLoop<TSession>(
  session: TSession,
  messageSource: MessageSource,
  config: ChatLoopConfig,
  callbacks: ChatLoopCallbacks<TSession>,
): Promise<void> {
  let turnCount = 0;

  while (true) {
    turnCount++;

    const input = await messageSource.nextMessage(turnCount);

    if (input == null) {
      break;
    }

    await callbacks.sendMessage(session, input, turnCount);

    if (config.once) {
      break;
    }
  }
}
