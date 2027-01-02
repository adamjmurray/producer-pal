#!/usr/bin/env node
// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { Command } from "commander";
import "#evals/shared/install-fetch-dispatcher.ts";
import {
  type AgentCliChatOptions,
  runAgentCliChat,
} from "#evals/chat/agent-cli/agent-cli-chat.ts";
import { getAgentCliTransport } from "#evals/chat/agent-cli/agent-cli-registry.ts";
import { applyContextOrExit } from "#evals/shared/local-context/apply-context-to-models.ts";
import { listModels } from "#evals/shared/list-models.ts";
import { LOCAL_DEFAULT_BASE_URL } from "#evals/shared/provider-configs.ts";
import { parseContextTokens } from "#evals/shared/local-context/parse-context-tokens.ts";
import {
  LIST_MODELS_HINT,
  type ModelSpec,
  parseModelArgOrExit,
} from "#evals/shared/parse-model-arg.ts";
import { SYSTEM_INSTRUCTION } from "#src/shared/config.ts";
import { runChat } from "./chat.ts";
import {
  resumeConversation,
  withTrialConfig,
} from "#evals/conversations/resume-conversation.ts";
import { collapseStdoutNewlines } from "./shared/collapse-stdout-newlines.ts";
import { type ChatOptions } from "./shared/types.ts";

collapseStdoutNewlines();

const program = new Command();

interface RawChatOptions extends Omit<ChatOptions, "provider" | "model"> {
  model?: string | boolean;
  listModels?: string | boolean;
  baseUrl?: string;
  context?: number;
  resume?: string;
}

program
  .name("chat")
  .description("Chat with AI providers")
  .showHelpAfterError(true)
  .option(
    "-m, --model [model]",
    "Model as provider/model (e.g., google/gemini-4-neon). The provider can be omitted for claude-*, gpt-* and gemini-* models (e.g., claude-sonnet-5-6)",
  )
  .option(
    "--list-models [provider]",
    "List models for a provider (omit to list providers), then exit without chatting",
  )
  .option(
    "-t, --thinking <level>",
    "Thinking/reasoning level (provider-specific)",
  )
  .option(
    "-T, --thinking-summary <level>",
    "Reasoning summary detail (auto, concise, detailed) - provider-specific",
    "auto",
  )
  .option(
    "-r, --randomness <number>",
    "Temperature (0.0-1.0)",
    Number.parseFloat,
  )
  .option("-o, --output-tokens <number>", "Max output tokens", Number.parseInt)
  .option(
    "-i, --instructions <text>",
    'System instructions (default: built-in, "" to disable)',
  )
  .option("-1, --once", "Exit after generating one response")
  .option(
    "-s, --sequence <messages...>",
    "Multiple messages to send in sequence",
  )
  .option("-f, --file <path>", "File containing messages (one per line)")
  .option("-u, --usage", "Show per-step token usage")
  .option(
    "-b, --base-url <url>",
    `Base URL for local provider (default: ${LOCAL_DEFAULT_BASE_URL})`,
  )
  .option(
    "--context <tokens>",
    "Context size for a local/... model (Ollama or LM Studio): Ollama runs a <model>-ctx<tokens> copy with that num_ctx; LM Studio reloads the model at that size if it is loaded at another",
    parseContextTokens,
  )
  .option(
    "--resume <file>",
    "Continue an eval trial's saved conversation (the path the eval printed); its model and settings are the defaults, and each turn is saved back",
  )
  .argument("[text...]", "Initial text to start conversation")
  .action(async (textArray: string[], rawOptions: RawChatOptions) => {
    const resumed =
      rawOptions.resume == null
        ? null
        : await resumeConversation(rawOptions.resume, rawOptions);

    // Apply --base-url to env so local provider picks it up
    if (rawOptions.baseUrl) {
      process.env.LOCAL_BASE_URL = rawOptions.baseUrl;
    }

    if (rawOptions.listModels != null) {
      process.exit(
        await listModels(rawOptions.listModels, {
          baseUrl: rawOptions.baseUrl,
        }),
      );
    }

    const modelArg =
      typeof rawOptions.model === "string" ? rawOptions.model : "";

    if (!modelArg) {
      program.error(
        `required option '-m, --model <model>' not specified. ${LIST_MODELS_HINT}`,
      );
    }

    const initialText = textArray.join(" ");

    let { provider, model } = parseModelArgOrExit(program, modelArg);

    if (rawOptions.context != null) {
      [{ provider, model }] = (await applyContextOrExit(
        program,
        [{ provider, model }],
        rawOptions.context,
      )) as [ModelSpec];
    }

    // The agent-CLI providers run through a spawned subprocess, not the AI SDK
    // this CLI streams from, so they get their own loop.
    const isAgentCli = getAgentCliTransport(provider) != null;
    // Undefined lets the agent-CLI session use its own prompt, written for a
    // CLI that replaces its agent prompt with it. An explicit -i still wins,
    // including -i "" to disable.
    const instructions = isAgentCli
      ? rawOptions.instructions
      : (rawOptions.instructions ?? SYSTEM_INSTRUCTION);
    // Typed wider than ChatOptions so the agent-CLI loop can see --base-url
    // and name it among the flags it ignores.
    const options: AgentCliChatOptions = {
      ...rawOptions,
      provider,
      model,
      instructions,
    };

    if (resumed != null && isAgentCli !== (resumed.agentSession != null)) {
      program.error(
        `--resume: this conversation needs the ${resumed.provider} provider`,
      );
    }

    if (isAgentCli) {
      const session = resumed?.agentSession;

      if (resumed != null && session != null) {
        await withTrialConfig(rawOptions.resume as string, resumed, (resume) =>
          runAgentCliChat(initialText, options, {
            session,
            ...(resume.mcpUrl != null && { mcpUrl: resume.mcpUrl }),
            ...(resume.sampleAudio != null && {
              sampleAudio: resume.sampleAudio,
            }),
          }),
        );

        return;
      }

      await runAgentCliChat(initialText, options);

      return;
    }

    if (resumed != null) {
      await withTrialConfig(rawOptions.resume as string, resumed, (resume) =>
        runChat(initialText, options, resume),
      );

      return;
    }

    await runChat(initialText, options);
  });

program.parse();
