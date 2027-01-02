// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * The contract every agent-CLI eval transport implements.
 *
 * These transports drive a coding-agent CLI (Codex, Claude Code, …) as a
 * subprocess instead of calling a model API: the CLI owns the conversation and
 * the MCP connection, we hand it a prompt on stdin and read a JSONL event
 * stream back. That buys subscription auth instead of metered API keys, at the
 * cost of one CLI-shaped argv and event schema per vendor.
 *
 * Everything those two schemas do NOT differ on — spawning, temp session dirs,
 * carrying a session id across turns, rendering a turn, judging — lives in the
 * sibling modules here and is shared. A transport is only the vendor-specific
 * part: argv, stream parsing, and model naming.
 */

import { type EvalProvider } from "#evals/scenarios/types.ts";
import { type StepTiming, type TokenUsage } from "#webui/chat/sdk/types.ts";
import { type NamedThinkingLevel, type ToolCall } from "../shared/types.ts";

export const DEFAULT_AGENT_CLI_SYSTEM_PROMPT =
  "You are Producer Pal, an AI assistant for music production in Ableton Live. " +
  "Use only the available Producer Pal MCP tools (ppal-*) to inspect or change " +
  "the Live Set. Do not use shell commands, files, web search, or subagents.";

/** The MCP server name every transport registers Producer Pal under. */
export const MCP_SERVER_NAME = "producer-pal";

/** Inputs shared by MCP turns and standalone judge calls. */
export interface AgentCliArgsInput {
  /** System instructions text, for CLIs that take it on argv. */
  instructions: string;
  /** File holding the same text, for CLIs that take a path. */
  instructionsFile: string;
  /** Friendly alias or explicit model id. */
  model: string;
  /** The CLI's own reasoning-effort value (see `agentCliEffort`); absent keeps
   *  the CLI's default. */
  effort?: string;
  /** What the transport's `prepareArgs` returned for this working directory. */
  preparedArgs?: string[];
}

/** Inputs for one turn of an MCP-connected session. */
export interface AgentCliTurnArgsInput extends AgentCliArgsInput {
  mcpUrl: string;
  /** Whether the session turns sample audio on. */
  sampleAudio?: boolean;
  /** Session id captured from an earlier turn; absent on the first turn. */
  resumeSessionId?: string;
}

/** What a transport gets to set up a working directory. */
export interface AgentCliPrepareInput {
  /** System instructions for the session or judge call. */
  instructions: string;
  /** Producer Pal's MCP endpoint; absent for a judge call, which has no tools. */
  mcpUrl?: string;
  /** Whether the session turns sample audio on. */
  sampleAudio?: boolean;
}

/** One parsed turn, in the shape the scenario runner grades. */
export interface ParsedAgentTurn {
  text: string;
  toolCalls: ToolCall[];
  /** The CLI's own conversation id, replayed to resume the next turn. */
  sessionId?: string;
  usage?: TokenUsage;
  /** The model's reasoning, when the CLI streams it. */
  reasoningText?: string;
  /** Why the turn stopped, when the CLI reports it. */
  finishReason?: string;
  /**
   * The turn's generation speed, when the CLI reports how long the model took.
   * A transport that reports nothing leaves this unset, and the session times
   * the subprocess instead.
   */
  timing?: StepTiming;
}

export interface AgentCliTransport {
  /** Eval provider id this transport backs (`-m <provider>/<model>`). */
  provider: EvalProvider;
  /** CLI name, used in error messages. */
  label: string;
  /** Executable to spawn. */
  bin: string;
  /** Env var overriding `bin` — also the test seam for a fixture binary. */
  binEnvVar: string;
  /** mkdtemp prefix for a session's working directory. */
  tmpPrefix: string;
  /**
   * Env vars removed before spawning, so the CLI falls back to the logged-in
   * subscription instead of billing an API key that happens to be exported.
   */
  strippedEnvVars: string[];
  /** Friendly model names `--list-models` advertises for this provider. */
  models: string[];
  /** Model this provider judges with, kept distinct from the one under test. */
  judgeModel: string;
  /** The CLI's reasoning-effort value for each thinking level it can express.
   *  A level missing here is refused up front rather than sent. */
  efforts: Partial<Record<NamedThinkingLevel, string>>;
  /** Build argv for an initial or resumed MCP turn. Each transport resolves
   *  its own friendly aliases, so `model` arrives exactly as the user typed. */
  buildTurnArgs: (input: AgentCliTurnArgsInput) => string[];
  /** Build argv for an isolated judge call (no MCP, no tools). */
  buildJudgeArgs: (input: AgentCliArgsInput) => string[];
  /**
   * Parse one turn's JSONL stdout, throwing on a reported failure. The working
   * directory is for a CLI that writes part of the turn to a file there; it is
   * absent when only the stream is at hand.
   */
  parseStream: (stdout: string, workingDir?: string) => ParsedAgentTurn;
  /**
   * Count the model actions in one stream event — tool calls and replies — for
   * the turn's step budget. Read live off stdout, so it sees each event once,
   * in order, and cannot look at anything the turn hasn't emitted yet.
   */
  countSteps: (event: Record<string, unknown>) => number;
  /**
   * Check, after a turn, for a failure the stream can't show. Returns an error
   * that fails the turn, or undefined.
   */
  checkTurn?: (sessionId: string) => Promise<string | undefined>;
  /**
   * Set up a session's or judge call's working directory before its first
   * call. Returns arguments every call from it adds.
   */
  prepareArgs?: (
    transport: AgentCliTransport,
    workingDir: string,
    input: AgentCliPrepareInput,
  ) => Promise<string[]>;
  /**
   * Wrap the user message for a CLI that doesn't read a plain prompt on stdin.
   */
  encodePrompt?: (prompt: string) => string;
}

/**
 * Copy an environment without the vars that would redirect a CLI off its
 * logged-in subscription (and without the undefined values spawn rejects).
 *
 * @param env - Parent process environment
 * @param stripped - Variable names to drop
 * @returns Environment safe to hand to the CLI
 */
export function scrubAgentCliEnv(
  env: NodeJS.ProcessEnv,
  stripped: string[],
): Record<string, string> {
  const drop = new Set(stripped);
  const result: Record<string, string> = {};

  for (const [key, value] of Object.entries(env)) {
    if (typeof value === "string" && !drop.has(key)) {
      result[key] = value;
    }
  }

  return result;
}

/**
 * Translate a thinking level into the CLI's own reasoning-effort value.
 *
 * @param transport - Transport describing the CLI
 * @param level - A thinking level (`off`, `low`, ..., or a token budget)
 * @returns The CLI's effort value, or undefined when it can't express the level
 */
export function agentCliEffort(
  transport: AgentCliTransport,
  level: string,
): string | undefined {
  return transport.efforts[level as NamedThinkingLevel];
}
