// Producer Pal
// Copyright (C) 2026 Taylor Haun, Adam Murray
// AI assistance: Codex (OpenAI), Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * The JSONL scaffolding every agent-CLI transport parses through.
 *
 * The vendors' event schemas differ, but the shape around them does not: split
 * stdout into lines, skip whatever isn't JSON, fold each event into an
 * accumulator, and either throw the CLI's own error or hand back one turn. Only
 * the fold is per-vendor — that is the callback a transport supplies.
 */

import {
  type StepTiming,
  type TokenUsage,
  tokensPerSecond,
} from "#webui/chat/sdk/types.ts";
import { mcpResultExtras, mcpResultText } from "../shared/mcp-result-text.ts";
import { type ToolCall } from "../shared/types.ts";
import { type ParsedAgentTurn } from "./agent-cli-transport.ts";

/** The accumulator a transport folds its events into. */
export interface AgentStreamState {
  /** Assistant messages in order, joined by the transport's separator. */
  textParts: string[];
  /** Reasoning blocks in order; a transport that can't see them leaves it empty. */
  reasoningParts: string[];
  toolCalls: ToolCall[];
  /** Calls awaiting a result, keyed however the transport pairs its events. */
  openCalls: Map<string, ToolCall>;
  sessionId?: string;
  usage?: TokenUsage;
  /** Why the turn stopped, when the CLI reports it. */
  finishReason?: string;
  /** The turn's generation speed, when the CLI reported the time it took. */
  timing?: StepTiming;
  /** Set to fail the whole turn; the CLI's own message. */
  error?: string;
}

export interface ParseAgentCliStreamOptions {
  /** CLI name, prefixed to a thrown error. */
  label: string;
  /** Separator between assistant messages ("" concatenates, as Codex does). */
  textSeparator: string;
  /** Fold one parsed event into the accumulator. */
  handleEvent: (
    event: Record<string, unknown>,
    state: AgentStreamState,
  ) => void;
}

/**
 * Parse one turn of JSONL into the shared eval result shape.
 *
 * @param stdout - The CLI's JSONL stdout
 * @param options - Label, text separator, and the per-vendor event handler
 * @returns Parsed assistant text, tool calls, session ID, and token usage
 * @throws Error when the stream reported a failed turn
 */
export function parseAgentCliStream(
  stdout: string,
  options: ParseAgentCliStreamOptions,
): ParsedAgentTurn {
  const state: AgentStreamState = {
    textParts: [],
    reasoningParts: [],
    toolCalls: [],
    openCalls: new Map(),
  };

  for (const line of stdout.split("\n")) {
    const event = parseJsonlLine(line);

    if (event != null) {
      options.handleEvent(event, state);
    }
  }

  if (state.error != null) {
    throw new Error(`${options.label} error: ${state.error}`);
  }

  return {
    text: state.textParts.join(options.textSeparator),
    toolCalls: state.toolCalls,
    ...(state.sessionId != null ? { sessionId: state.sessionId } : {}),
    ...(state.reasoningParts.length > 0
      ? { reasoningText: state.reasoningParts.join("\n\n") }
      : {}),
    ...(state.finishReason != null ? { finishReason: state.finishReason } : {}),
    ...(state.usage != null ? { usage: state.usage } : {}),
    ...(state.timing != null ? { timing: state.timing } : {}),
  };
}

/**
 * Build a turn's timing from its output tokens and how long they took.
 *
 * These CLIs report one figure per turn, so there is no time to first token.
 *
 * @param outputTokens - Tokens the turn generated
 * @param durationMs - Milliseconds those tokens took
 * @returns The timing, or undefined when the rate isn't measurable
 */
export function turnTiming(
  outputTokens: number | undefined,
  durationMs: number | undefined,
): StepTiming | undefined {
  const outputTokensPerSecond = tokensPerSecond(outputTokens, durationMs);

  return outputTokensPerSecond == null ? undefined : { outputTokensPerSecond };
}

/**
 * Parse a JSONL line, ignoring diagnostics written to stdout.
 *
 * @param line - One stdout line
 * @returns Parsed event, or undefined for blank or non-JSON output
 */
export function parseJsonlLine(
  line: string,
): Record<string, unknown> | undefined {
  const trimmed = line.trim();

  if (!trimmed) {
    return undefined;
  }

  try {
    return JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    return undefined;
  }
}

/**
 * Normalize tool arguments, which arrive as an object or a JSON string.
 *
 * @param value - Raw arguments from the stream
 * @returns Object arguments for the shared tool-call shape
 */
export function toToolArguments(value: unknown): Record<string, unknown> {
  if (value != null && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }

  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;

      if (
        parsed != null &&
        typeof parsed === "object" &&
        !Array.isArray(parsed)
      ) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return {};
    }
  }

  return {};
}

/**
 * Store an MCP tool result on the call that produced it.
 *
 * `result` is the payload alone, matching the AI SDK path — but the relayed
 * `WARNING:` blocks live in the content blocks after it, so they are collected
 * separately instead of being dropped along with them.
 *
 * A whole `CallToolResult` also carries `isError`, which grading prefers over
 * guessing from the result's shape. A bare content array (what Claude Code
 * hands over) carries no flag, so none is recorded.
 *
 * @param call - The call the result belongs to
 * @param value - Raw MCP result, its content array, or plain text
 */
export function recordToolResult(call: ToolCall, value: unknown): void {
  call.result = stringifyToolResult(value);

  const isError = (value as { isError?: unknown } | null | undefined)?.isError;

  if (typeof isError === "boolean") {
    call.isError = isError;
  }

  Object.assign(call, mcpResultExtras(value));
}

/**
 * Serialize an MCP tool result for eval reports.
 *
 * Unwrap the first text block so results read like the AI SDK path's — this
 * string is what the console, the JSON report, and the judge prompt all show.
 *
 * @param value - Raw MCP result, its content array, or plain text
 * @returns String result
 */
export function stringifyToolResult(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }

  return mcpResultText(value) || JSON.stringify(value);
}

/**
 * Return a numeric token counter, or zero when absent.
 *
 * @param value - Raw counter
 * @returns Numeric counter
 */
export function tokenCount(value: unknown): number {
  return typeof value === "number" ? value : 0;
}

/**
 * Narrow a stream value to an object.
 *
 * @param value - Anything from the stream
 * @returns The value as an object, or undefined for anything else
 */
export function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value != null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}
