// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Mistral Vibe CLI's half of the agent-CLI transport contract: the `vibe -p`
 * argv and the journal entries `--output streaming` writes back.
 *
 * Isolation is `--system-prompt-file`, which replaces Vibe's own prompt, and
 * the tool filter `vibe-workspace.ts` returns. Vibe's built-in tools stay
 * listed to the model, but in headless mode a filtered-out tool is denied.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type TokenUsage } from "#webui/chat/sdk/types.ts";
import {
  type AgentStreamState,
  asRecord,
  parseAgentCliStream,
  recordToolResult,
  tokenCount,
  toToolArguments,
} from "../../agent-cli-stream.ts";
import {
  type AgentCliArgsInput,
  type AgentCliTransport,
  type AgentCliTurnArgsInput,
  type ParsedAgentTurn,
} from "../../agent-cli-transport.ts";
import { type ToolCall } from "../../../shared/types.ts";
import {
  prepareVibeWorkspace,
  VIBE_EXPORT_DIR,
  VIBE_MCP_SERVER,
} from "./vibe-workspace.ts";

/** Aliases from Vibe's model catalog; any other alias or id passes through. */
export const VIBE_MODELS = [
  "mistral-5-flash",
  "mistral-large-4",
  "mistral-5-nano",
  "glm-5-3",
];

/** How Vibe names our tools: `mcp_<server>.<tool>`, hyphens as underscores. */
const MCP_TOOL_PREFIX = `mcp_${VIBE_MCP_SERVER.replaceAll("-", "_")}.`;

export const VIBE_TRANSPORT: AgentCliTransport = {
  provider: "vibe",
  label: "vibe CLI",
  bin: "vibe",
  binEnvVar: "VIBE_BIN",
  tmpPrefix: "producer-pal-vibe-",
  // An exported key would bill it instead of the signed-in account.
  strippedEnvVars: ["MISTRAL_API_KEY"],
  models: VIBE_MODELS,
  judgeModel: "mistral-5-flash",
  // Which levels exist depends on the model; Vibe refuses one it can't run.
  efforts: {
    off: "off",
    low: "low",
    medium: "medium",
    high: "high",
    ultra: "max",
  },
  buildTurnArgs: vibeTurnArgs,
  buildJudgeArgs: vibeJudgeArgs,
  parseStream: parseVibeStream,
  countSteps: countVibeSteps,
  prepareArgs: prepareVibeWorkspace,
};

/**
 * Build arguments for an initial or resumed Vibe eval turn.
 *
 * A session keeps the model and thinking level it started with, and Vibe
 * refuses either flag on a resume.
 *
 * @param input - Model, instructions file, and optional session ID
 * @returns Vibe CLI arguments
 */
export function vibeTurnArgs(input: AgentCliTurnArgsInput): string[] {
  return input.resumeSessionId == null
    ? vibeJudgeArgs(input)
    : [...baseArgs(input), "--resume", input.resumeSessionId];
}

/**
 * Build arguments for an isolated Vibe judge call.
 * @param input - Model, instructions file, and prepared arguments
 * @returns Vibe CLI arguments
 */
export function vibeJudgeArgs(input: AgentCliArgsInput): string[] {
  return [
    ...baseArgs(input),
    "--model",
    input.model,
    ...(input.effort != null ? ["--thinking", input.effort] : []),
  ];
}

/**
 * @param input - Instructions file and prepared arguments
 * @returns The arguments every call shares
 */
function baseArgs(input: AgentCliArgsInput): string[] {
  return [
    // No value: the prompt is read from stdin.
    "-p",
    "--output",
    "streaming",
    "--system-prompt-file",
    input.instructionsFile,
    // Headless mode can't ask, and the tool filter already denies the rest.
    "--auto-approve",
    ...(input.preparedArgs ?? []),
  ];
}

/**
 * Count the model's actions in one Vibe entry, for the step budget.
 *
 * Vibe doesn't mark where a generation ends, so each tool call and each reply
 * costs a step. Looking up a tool's signature is not counted: Vibe makes the
 * model do it before a first call, and no other CLI charges for it.
 *
 * @param event - Parsed Vibe journal entry
 * @returns Steps this entry spent
 */
export function countVibeSteps(event: Record<string, unknown>): number {
  if (event.type === "message") {
    return event.role === "assistant" ? 1 : 0;
  }

  return event.type === "effect" && !isToolLookup(event) ? 1 : 0;
}

/**
 * Parse one Vibe JSONL turn into the shared eval result shape.
 * @param stdout - Vibe JSONL stdout
 * @param workingDir - Where the turn's `export.json` is, for token usage
 * @returns Parsed assistant text, MCP calls, session ID, and token usage
 */
export function parseVibeStream(
  stdout: string,
  workingDir?: string,
): ParsedAgentTurn {
  const parsed = parseAgentCliStream(stdout, {
    label: "vibe CLI",
    textSeparator: "\n\n",
    handleEvent,
  });
  const usage = workingDir == null ? undefined : readExportUsage(workingDir);

  return { ...parsed, ...(usage != null ? { usage } : {}) };
}

/**
 * Apply a Vibe journal entry to the current turn accumulator.
 * @param event - Parsed Vibe journal entry
 * @param state - Mutable turn accumulator
 */
function handleEvent(
  event: Record<string, unknown>,
  state: AgentStreamState,
): void {
  if (typeof event.sessionId === "string") {
    state.sessionId = event.sessionId;
  }

  if (event.type === "message" && event.role === "assistant") {
    state.textParts.push(...textBlocks(event.content));
  } else if (event.type === "reasoning" && typeof event.text === "string") {
    if (event.text !== "") {
      state.reasoningParts.push(event.text);
    }
  } else if (event.type === "effect") {
    handleEffect(event, state);
  }
}

/**
 * @param content - A message's content blocks
 * @returns The non-empty text of its text blocks
 */
function textBlocks(content: unknown): string[] {
  if (!Array.isArray(content)) {
    return [];
  }

  return (content as Array<{ type?: unknown; text?: unknown } | null>)
    .filter((block) => block?.type === "text")
    .map((block) => block?.text)
    .filter((text): text is string => typeof text === "string" && text !== "");
}

/**
 * Record a Producer Pal tool call and its result.
 *
 * An entry is keyed by its id, so one that is written again as it settles
 * updates the same call instead of adding a second.
 *
 * @param event - An `effect` entry
 * @param state - Mutable turn accumulator
 */
function handleEffect(
  event: Record<string, unknown>,
  state: AgentStreamState,
): void {
  const detail = asRecord(event.detail);
  const toolName = detail?.toolName;

  if (typeof toolName !== "string" || !toolName.startsWith(MCP_TOOL_PREFIX)) {
    return;
  }

  const key = String(event.id);
  let call = state.openCalls.get(key);

  if (call == null) {
    call = {
      // Vibe turns the hyphens in a tool name into underscores.
      name: toolName.slice(MCP_TOOL_PREFIX.length).replaceAll("_", "-"),
      args: toToolArguments(detail?.input),
    };
    state.toolCalls.push(call);
    state.openCalls.set(key, call);
  }

  recordEffectResult(call, asRecord(event.state));
}

/**
 * Store a settled call's result.
 * @param call - The call the result belongs to
 * @param effect - The entry's `state`
 */
function recordEffectResult(
  call: ToolCall,
  effect: Record<string, unknown> | undefined,
): void {
  if (effect?.status !== "completed" && effect?.status !== "failed") {
    return;
  }

  const output = asRecord(effect.output);
  const failed = effect.status === "failed" || output?.type === "failure";

  if (Array.isArray(output?.content) && output.content.length > 0) {
    recordToolResult(call, output.content);
  } else {
    const message = asRecord(effect.error)?.message;

    call.result = typeof message === "string" ? message : "";
  }

  call.isError = failed;

  if (failed) {
    call.result = `ERROR: ${call.result ?? ""}`;
  }
}

/**
 * @param event - An `effect` entry
 * @returns True when the model was looking up tools rather than calling one
 */
function isToolLookup(event: Record<string, unknown>): boolean {
  return asRecord(event.detail)?.toolName === "search_tool_functions";
}

/**
 * Read the turn's token usage from the file `--output-dir` wrote.
 *
 * The stream carries no usage. Each run overwrites the file with its own
 * totals, so on a resumed turn this is that turn alone.
 *
 * @param workingDir - The session's working directory
 * @returns Shared token usage, or undefined when there is none to read
 */
function readExportUsage(workingDir: string): TokenUsage | undefined {
  let usage: Record<string, unknown> | undefined;

  try {
    const file = join(workingDir, VIBE_EXPORT_DIR, "export.json");

    usage = asRecord(asRecord(JSON.parse(readFileSync(file, "utf8")))?.usage);
  } catch {
    return undefined;
  }

  if (usage == null) {
    return undefined;
  }

  const cached = tokenCount(usage.cached_input_tokens);

  return {
    // Like Codex, `input_tokens` already includes the cached ones.
    inputTokens: tokenCount(usage.input_tokens),
    outputTokens: tokenCount(usage.output_tokens),
    ...(cached > 0 ? { cacheReadTokens: cached } : {}),
  };
}
