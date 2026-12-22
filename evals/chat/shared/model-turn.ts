// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * One model turn over the AI SDK: stream the response, print it, and collect
 * what the caller needs to carry the conversation forward. Shared by the
 * interactive chat and the scenario session.
 */

import {
  type LanguageModel,
  type ModelMessage,
  type ToolSet,
  stepCountIs,
  streamText,
} from "ai";
import { MAX_TOOL_STEPS } from "#evals/shared/step-budget.ts";
import { type EvalProvider } from "#evals/scenarios/types.ts";
import {
  type StepTiming,
  type TokenUsage,
  toStepTiming,
  toTokenUsage,
} from "#webui/chat/sdk/types.ts";
import { processCliStream } from "../stream.ts";
import { type TurnResult } from "./types.ts";

/**
 * The cap for OpenRouter and the Vercel gateway. OpenRouter reserves credit
 * for the whole cap, so it can't be left at the model's maximum.
 */
export const DEFAULT_MAX_TOKENS = 8192;

/**
 * Local models (LM Studio, Ollama, Unsloth) can think for tens of thousands of
 * tokens, and reasoning counts against the cap: Qwen 4 spent over 32K planning
 * a reharmonization it then finished. So the cap is high, only stopping a
 * runaway loop.
 */
export const LOCAL_MAX_TOKENS = 131072;

/**
 * The output cap to use when none was given.
 *
 * Anthropic, OpenAI and Google get none, as in the chat UI: the API then allows
 * the model's own maximum. A low cap ends a thinking model's turn before it
 * acts. A local model is capped at half its loaded context when that is known: a
 * server may refuse a request whose cap plus prompt doesn't fit, and the
 * prompt (Skills and tool schemas) takes a large share.
 *
 * @param provider - The provider the turn runs on
 * @param contextLength - The local model's loaded context length, if known
 * @returns The default max output tokens, or undefined for the model's own
 */
export function defaultMaxOutputTokens(
  provider: EvalProvider | undefined,
  contextLength?: number,
): number | undefined {
  if (provider === "openrouter" || provider === "vercel") {
    return DEFAULT_MAX_TOKENS;
  }

  if (provider !== "local") {
    return undefined;
  }

  return contextLength != null && contextLength > 0
    ? Math.min(LOCAL_MAX_TOKENS, Math.max(1, Math.floor(contextLength / 2)))
    : LOCAL_MAX_TOKENS;
}

export interface ModelTurnParams {
  model: LanguageModel;
  /** History so far, ending with the user message for this turn. */
  messages: ModelMessage[];
  tools: ToolSet;
  /** Ids of tool calls whose MCP result was an error (see createMcpTools). */
  erroredToolCallIds: Set<string>;
  /** Last step's usage from the previous turn, for the "new content" figure. */
  prevUsage?: TokenUsage | undefined;
  showUsage?: boolean | undefined;
  instructions?: string | undefined;
  providerOptions?: Parameters<typeof streamText>[0]["providerOptions"];
  temperature?: number | undefined;
  /** Output cap for each model call; absent uses the provider's default. */
  maxOutputTokens?: number | undefined;
  /** Picks the default output cap when `maxOutputTokens` is absent. */
  provider?: EvalProvider | undefined;
  /** The local model's loaded context length, which bounds that default. */
  contextLength?: number | undefined;
}

export interface ModelTurn {
  turnResult: TurnResult;
  stepUsages: TokenUsage[];
  /** One entry per step, empty when nothing was measurable. */
  stepTimings: StepTiming[];
  /** Pass as the next turn's `prevUsage`. */
  lastUsage: TokenUsage | undefined;
  /**
   * What the model generated, to append to the history. Empty after a stream
   * error: the error was already shown, and the response has nothing to read.
   */
  responseMessages: ModelMessage[];
}

/**
 * Run one streamed model turn.
 *
 * @param params - Model, history, tools and per-turn settings
 * @returns The turn's result, per-step stats and the messages to append
 */
export async function runModelTurn(
  params: ModelTurnParams,
): Promise<ModelTurn> {
  const stepUsages: TokenUsage[] = [];
  const stepTimings: StepTiming[] = [];

  const result = streamText({
    model: params.model,
    messages: params.messages,
    tools: Object.keys(params.tools).length > 0 ? params.tools : undefined,
    stopWhen: stepCountIs(MAX_TOOL_STEPS),
    providerOptions: params.providerOptions,
    temperature: params.temperature,
    maxOutputTokens:
      params.maxOutputTokens ??
      defaultMaxOutputTokens(params.provider, params.contextLength),
    instructions: params.instructions,
    // Errors are rendered (in red) by processCliStream via the stream's
    // "error" part; suppress the SDK's default raw dump.
    onError: () => {},
    // The usage line itself is printed by processCliStream, off the
    // finish-step part that carries both usage and timings.
    onStepEnd: (event) => {
      stepUsages.push(toTokenUsage(event.usage));
      // Empty when nothing was measurable, so the two arrays stay aligned and
      // each rate keeps the step's output tokens as its weight.
      stepTimings.push(toStepTiming(event.performance) ?? {});
    },
  });

  const turnResult = await processCliStream(result, {
    showUsage: params.showUsage,
    prevUsage: params.prevUsage,
    erroredToolCallIds: params.erroredToolCallIds,
  });
  const lastUsage = stepUsages.at(-1) ?? params.prevUsage;

  // On a stream error, result.responseMessages rejects.
  if (turnResult.error != null) {
    return {
      turnResult,
      stepUsages,
      stepTimings,
      lastUsage,
      responseMessages: [],
    };
  }

  // responseMessages accumulates across every step: as of AI SDK v7 a step's
  // response.messages holds only that step's messages, so reading the final
  // step alone would drop earlier tool calls and results from the next turn.
  return {
    turnResult,
    stepUsages,
    stepTimings,
    lastUsage,
    responseMessages: await result.responseMessages,
  };
}
