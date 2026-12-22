// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Antigravity CLI's half of the agent-CLI transport contract: the `agy` argv
 * and the `stream-json` events it writes back.
 *
 * The isolation is in the files `antigravity-workspace.ts` writes; argv only
 * points at them.
 */

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { TOOLS } from "#evals/shared/tool-names.ts";
import { type TokenUsage } from "#webui/chat/sdk/types.ts";
import {
  type AgentStreamState,
  asRecord,
  parseAgentCliStream,
  tokenCount,
  toToolArguments,
  turnTiming,
} from "../../agent-cli-stream.ts";
import {
  type AgentCliArgsInput,
  type AgentCliTransport,
  type AgentCliTurnArgsInput,
  type ParsedAgentTurn,
} from "../../agent-cli-transport.ts";
import { type ToolCall } from "../../../shared/types.ts";
import {
  ANTIGRAVITY_MCP_SERVER,
  prepareAntigravityWorkspace,
} from "./antigravity-workspace.ts";
import { splitFlatToolResult } from "./flat-tool-result.ts";
import {
  type FileRead,
  type SavedResult,
  unreadConnectError,
} from "./unread-connect-result.ts";

/**
 * Base ids, which take `--effort`. An id with the effort in it
 * (`gemini-helium-low`) also passes through, but `agy` refuses it together
 * with `--thinking`.
 */
export const ANTIGRAVITY_MODELS = ["gemini-helium"];

/** Reads the file a too-big tool result was saved to; undefined if missing. */
export type ReadSpilledOutput = (
  conversationId: string,
  stepIndex: number,
) => string | undefined;

export const ANTIGRAVITY_TRANSPORT: AgentCliTransport = {
  provider: "antigravity",
  label: "agy CLI",
  bin: "agy",
  binEnvVar: "ANTIGRAVITY_BIN",
  tmpPrefix: "producer-pal-antigravity-",
  // Either one moves the run off the signed-in account and onto metered billing.
  strippedEnvVars: ["GEMINI_API_KEY", "AGY_ADC_AUTH"],
  models: ANTIGRAVITY_MODELS,
  judgeModel: "gemini-helium",
  // `agy --effort` also takes none and max, but no model on a personal account
  // lists them, so `off` is refused up front.
  efforts: { low: "low", medium: "medium", high: "high", ultra: "xhigh" },
  buildTurnArgs: antigravityTurnArgs,
  buildJudgeArgs: antigravityJudgeArgs,
  parseStream: (stdout) => parseAntigravityStream(stdout),
  countSteps: countAntigravitySteps,
  prepareArgs: prepareAntigravityWorkspace,
  encodePrompt: encodeAntigravityPrompt,
};

/**
 * Build arguments for an initial or resumed Antigravity eval turn.
 * @param input - Model, prepared arguments, and optional conversation ID
 * @returns Antigravity CLI arguments
 */
export function antigravityTurnArgs(input: AgentCliTurnArgsInput): string[] {
  return [
    ...antigravityJudgeArgs(input),
    ...(input.resumeSessionId != null
      ? ["--conversation", input.resumeSessionId]
      : []),
  ];
}

/**
 * Build arguments for an isolated Antigravity judge call.
 * @param input - Model and prepared arguments
 * @returns Antigravity CLI arguments
 */
export function antigravityJudgeArgs(input: AgentCliArgsInput): string[] {
  return [
    ...(input.preparedArgs ?? []),
    // `-p` takes the prompt as its value and never reads stdin; this does.
    "--input-format",
    "stream-json",
    "--output-format",
    "stream-json",
    "--model",
    input.model,
    "--disable-slash-commands",
    ...(input.effort != null ? ["--effort", input.effort] : []),
  ];
}

/**
 * Wrap a user message as the one stdin line `--input-format stream-json` reads.
 * @param prompt - The user message
 * @returns One NDJSON line
 */
export function encodeAntigravityPrompt(prompt: string): string {
  return `${JSON.stringify({ event: "user", message: { content: prompt } })}\n`;
}

/**
 * Count the model generations in one Antigravity event, for the step budget.
 * @param event - Parsed Antigravity event
 * @returns Steps this event spent
 */
export function countAntigravitySteps(event: Record<string, unknown>): number {
  const step = stepUpdate(event);

  return step?.step_type === "agent_response" && step.state === "DONE" ? 1 : 0;
}

/**
 * Parse one Antigravity JSONL turn into the shared eval result shape.
 * @param stdout - Antigravity JSONL stdout
 * @param readSpilledOutput - Reads a tool result saved to a file
 * @returns Parsed assistant text, MCP calls, conversation ID, and token usage
 * @throws Error when the turn failed, or the model read only part of a saved
 *   ppal-connect result
 */
export function parseAntigravityStream(
  stdout: string,
  readSpilledOutput: ReadSpilledOutput = readSpilledOutputFile,
): ParsedAgentTurn {
  const turn: TurnTotals = { modelSeconds: 0, savedConnects: [], reads: [] };
  const parsed = parseAgentCliStream(stdout, {
    label: "agy CLI",
    textSeparator: "",
    handleEvent: (event, state) => {
      handleEvent(event, state, turn, readSpilledOutput);
    },
  });
  // A turn the step budget stopped has no `result` event. It already fails, and
  // the model may not have been done reading.
  const unread =
    turn.finished === true
      ? unreadConnectError(turn.savedConnects, turn.reads)
      : undefined;

  if (unread != null) {
    throw new Error(`agy CLI error: ${unread}`);
  }

  const timing = turnTiming(
    parsed.usage?.outputTokens,
    turn.modelSeconds * 1000,
  );

  return { ...parsed, ...(timing != null ? { timing } : {}) };
}

/** What a turn adds up across its steps. */
interface TurnTotals {
  /** Time spent generating, tool execution left out. */
  modelSeconds: number;
  /** The step the last text delta belonged to. */
  textStep?: unknown;
  /** `ppal-connect` results saved to a file. */
  savedConnects: SavedResult[];
  /** Files the model read, saved results among them. */
  reads: FileRead[];
  /** True once the closing `result` event arrived. */
  finished?: boolean;
}

/**
 * Apply an Antigravity stream event to the current turn accumulator.
 * @param event - Parsed Antigravity event
 * @param state - Mutable turn accumulator
 * @param turn - Totals kept across the turn's steps
 * @param readSpilledOutput - Reads a tool result saved to a file
 */
function handleEvent(
  event: Record<string, unknown>,
  state: AgentStreamState,
  turn: TurnTotals,
  readSpilledOutput: ReadSpilledOutput,
): void {
  const step = stepUpdate(event);

  if (typeof event.conversation_id === "string") {
    state.sessionId = event.conversation_id;
  }

  if (step?.step_type === "agent_response") {
    handleResponseStep(step, state, turn);
  } else if (step?.step_type === "tool") {
    handleToolStep(step, state, turn, readSpilledOutput);
  } else if (event.event === "result") {
    turn.finished = true;
    handleResult(event.result, state);
  }
}

/**
 * @param event - Parsed Antigravity event
 * @returns The `step_update` payload, if the event is one
 */
function stepUpdate(
  event: Record<string, unknown>,
): Record<string, unknown> | undefined {
  return event.event === "step_update"
    ? asRecord(event.step_update)
    : undefined;
}

/**
 * Collect a generation's text, and its usage once it finishes.
 * @param step - An `agent_response` step update
 * @param state - Mutable turn accumulator
 * @param turn - Totals kept across the turn's steps
 */
function handleResponseStep(
  step: Record<string, unknown>,
  state: AgentStreamState,
  turn: TurnTotals,
): void {
  if (typeof step.text_delta === "string" && step.text_delta !== "") {
    // A blank line keeps a pre-tool aside from running into the closing reply.
    if (state.textParts.length > 0 && turn.textStep !== step.step_index) {
      state.textParts.push("\n\n");
    }

    turn.textStep = step.step_index;
    state.textParts.push(step.text_delta);
  }

  if (step.state !== "DONE") {
    return;
  }

  turn.modelSeconds += tokenCount(step.duration_seconds);
  state.usage = addUsage(state.usage, asRecord(step.usage));
}

/**
 * Add one generation's token counters to the turn's.
 *
 * The `result` event's usage can't be used instead: it covers the whole
 * conversation, so on a resumed turn it counts the earlier turns again.
 *
 * @param total - Usage so far this turn
 * @param usage - One step's raw usage
 * @returns The new total
 */
function addUsage(
  total: TokenUsage | undefined,
  usage: Record<string, unknown> | undefined,
): TokenUsage | undefined {
  if (usage == null) {
    return total;
  }

  const sum = (key: keyof TokenUsage, raw: unknown): number =>
    ((total?.[key] as number | undefined) ?? 0) + tokenCount(raw);
  const cacheReadTokens = sum("cacheReadTokens", usage.cache_read_tokens);
  const reasoningTokens = sum("reasoningTokens", usage.thinking_tokens);

  return {
    // `input_tokens` leaves the cached ones out; `output_tokens` includes thinking.
    inputTokens: sum("inputTokens", usage.input_tokens),
    outputTokens: sum("outputTokens", usage.output_tokens),
    ...(cacheReadTokens > 0 ? { cacheReadTokens } : {}),
    ...(reasoningTokens > 0 ? { reasoningTokens } : {}),
  };
}

/**
 * Record a Producer Pal tool call and, once it finishes, its result.
 *
 * Antigravity calls every MCP tool through its own `call_mcp_tool`. Its other
 * tool (`view_file`, streamed as `read_file`) is not a Producer Pal call, but
 * shows how much of a saved result the model read.
 *
 * @param step - A `tool` step update
 * @param state - Mutable turn accumulator
 * @param turn - Totals kept across the turn's steps
 * @param readSpilledOutput - Reads a tool result saved to a file
 */
function handleToolStep(
  step: Record<string, unknown>,
  state: AgentStreamState,
  turn: TurnTotals,
  readSpilledOutput: ReadSpilledOutput,
): void {
  const info = asRecord(step.tool_info);
  const parameters = asRecord(info?.parameters);

  if (
    info?.name === "read_file" &&
    parameters != null &&
    step.state === "DONE" &&
    info.error == null
  ) {
    turn.reads.push(parameters);
  }

  if (
    info?.name !== "call_mcp_tool" ||
    parameters?.ServerName !== ANTIGRAVITY_MCP_SERVER ||
    typeof parameters.ToolName !== "string"
  ) {
    return;
  }

  const key = String(step.step_index);
  let call = state.openCalls.get(key);

  if (call == null) {
    call = {
      name: parameters.ToolName,
      args: toToolArguments(parameters.Arguments),
    };
    state.toolCalls.push(call);
    state.openCalls.set(key, call);
  }

  if (step.state === "ACTIVE") {
    return;
  }

  state.openCalls.delete(key);

  const stepIndex = Number(step.step_index);
  const saved = recordResult(call, info, () =>
    readSpilledOutput(state.sessionId ?? "", stepIndex),
  );

  if (saved != null && call.name === TOOLS.connect) {
    turn.savedConnects.push({ stepIndex, text: saved });
  }
}

/**
 * Store a finished call's result.
 *
 * A result too big to inline has no `output`: Antigravity saves it to a file
 * and tells the model where. Read the same file, or the recorded
 * `ppal-connect` result would be empty.
 *
 * @param call - The call the result belongs to
 * @param info - The step's `tool_info`
 * @param readSpilled - Reads this step's saved result
 * @returns The saved file's text, when the result came from one
 */
function recordResult(
  call: ToolCall,
  info: Record<string, unknown>,
  readSpilled: () => string | undefined,
): string | undefined {
  const error = asRecord(info.error);

  if (error != null) {
    const message = [info.output, error.message].find(
      (text): text is string => typeof text === "string",
    );
    const parts = splitFlatToolResult(message ?? "unknown error");

    Object.assign(call, parts, { result: `ERROR: ${parts.result ?? ""}` });
    call.isError = true;

    return undefined;
  }

  const saved = typeof info.output === "string" ? undefined : readSpilled();
  const output = saved ?? info.output;

  call.isError = false;

  if (typeof output === "string") {
    Object.assign(call, splitFlatToolResult(output));
  }

  return saved;
}

/**
 * Read the closing event: why the turn ended, and whether it failed.
 * @param value - The `result` payload
 * @param state - Mutable turn accumulator
 */
function handleResult(value: unknown, state: AgentStreamState): void {
  const result = asRecord(value);

  if (result == null) {
    return;
  }

  if (typeof result.finished_reason === "string") {
    state.finishReason = result.finished_reason;
  }

  if (result.status !== "SUCCESS") {
    state.error ??=
      typeof result.error === "string" && result.error !== ""
        ? result.error
        : `turn ended with status ${String(result.status)}`;
  } else if (
    state.textParts.length === 0 &&
    typeof result.response === "string" &&
    result.response !== ""
  ) {
    state.textParts.push(result.response);
  }
}

/**
 * Read the file Antigravity saved a too-big tool result to.
 * @param conversationId - The turn's conversation ID
 * @param stepIndex - The tool step's index
 * @returns The file's text, or undefined when it can't be read
 */
function readSpilledOutputFile(
  conversationId: string,
  stepIndex: number,
): string | undefined {
  try {
    return readFileSync(
      join(
        homedir(),
        ".gemini",
        "antigravity-cli",
        "brain",
        conversationId,
        ".system_generated",
        "steps",
        String(stepIndex),
        "output.txt",
      ),
      "utf8",
    );
  } catch {
    return undefined;
  }
}
