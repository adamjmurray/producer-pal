// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { type ProviderOptions } from "@ai-sdk/provider-utils";
import { type LanguageModel, type LanguageModelUsage } from "ai";

/**
 * The `Notation` union, inlined rather than imported from #src/shared/notation.
 * This module is compiled by BOTH the webui project (bundler resolution, which
 * rejects `.ts` in import paths) and the evals project (NodeNext, which requires
 * them) — evals imports TokenUsage from here — so no single spelling of that
 * import satisfies both. Same reason src/types/max-globals.d.ts inlines it.
 * types.test.ts asserts this stays identical to the real union.
 */
type Notation = "barbeat" | "midi-json" | "stark";

/** An image attached to a user message. */
export interface ChatImage {
  /** MIME type, e.g. "image/png". */
  mediaType: string;
  /** Base64 image bytes WITHOUT the `data:` URL prefix. */
  data: string;
}

/** A message to send with its attachments. */
export interface UserMessageInput {
  text: string;
  images?: ChatImage[];
}

/** What callers may send: plain text, or text plus attached images. */
export type UserMessage = string | UserMessageInput;

/**
 * Normalize a sent message to its object form, so callers that only have text
 * (the evals CLIs, subagent tasks) can keep passing a bare string.
 * @param message - Text, or text plus images
 * @returns The object form
 */
export function normalizeUserMessage(message: UserMessage): UserMessageInput {
  return typeof message === "string" ? { text: message } : message;
}

/**
 * The inverse: a message with nothing attached collapses back to plain text, so
 * a chat without images sends exactly the shape it always did.
 * @param input - Text plus any images
 * @returns The bare string, or the object when images are attached
 */
export function toSentMessage(input: UserMessageInput): UserMessage {
  return input.images?.length ? input : input.text;
}

/**
 * Intermediate message type for the AI SDK client.
 * We use this instead of the SDK's ModelMessage because ModelMessage uses
 * union content types (string | Array<Part>) that are awkward to incrementally
 * build during streaming and to format for the UI. This flat structure is
 * simpler for both the stream processor and the UIMessage formatter.
 */
export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  /**
   * When the message was created (ms since epoch), shown as its timestamp.
   * Stamped once and stored, so it survives save, restore and export. Display
   * only: never sent to a model. Absent on messages saved before this existed.
   */
  createdAt?: number;
  /**
   * Images the user attached to this message, in the order they were attached.
   * Sent to the model as image parts ahead of the text (buildModelMessages) and
   * persisted with the conversation. User messages only.
   */
  images?: ChatImage[];
  /** True for error messages persisted in history (not sent to LLM) */
  isError?: boolean;
  toolCalls?: Array<{
    id: string;
    name: string;
    args: Record<string, unknown>;
    /** Gemini's signature on this call, re-sent with it. */
    thoughtSignature?: string;
  }>;
  toolResults?: Array<{
    id: string;
    name: string;
    args: Record<string, unknown>;
    result: unknown;
    isError?: boolean;
    /** A failure as the SDK sent it within the turn (`Error: <message>`). */
    errorText?: string;

    /**
     * For a spawn_subagent result: the worker's chat history, kept for the UI
     * deep-dive. Persisted with the conversation but NEVER sent to the model
     * (buildModelMessages reads only `result`), so the orchestrator context can't
     * blow up. Absent for ordinary tool results.
     *
     * A resumed run stores only what it ADDED to the session it continued — the
     * seeded prefix already lives on the earlier run's entry, so each card shows
     * just its own work and a repeatedly-resumed worker doesn't re-persist its
     * whole history every time. collectSubagentTranscript stitches the entries
     * back into one session when seeding the next resume.
     */
    subagentTranscript?: ChatMessage[];

    /**
     * For a spawn_subagent result: which subagent produced it, 1-based. Doubles
     * as the worker's durable identity — resuming keeps the index, so every run
     * of one worker shares it, and `resumeFrom` addresses a worker by this
     * number. Absent for ordinary tool results and for spawns from before
     * subagents were resumable.
     */
    subagentIndex?: number;
  }>;

  reasoning?: string;
  /**
   * Structured reasoning blocks with provider signatures, captured from the
   * stream so they can be re-emitted verbatim on later turns. Re-sending the
   * signed thinking blocks keeps the Anthropic request prefix byte-stable across
   * turns, so the conversation history (incl. the ppal-connect skills result)
   * stays prompt-cached when adaptive thinking is on. `reasoning` holds the same
   * text flattened for display.
   */
  reasoningParts?: Array<{
    text: string;
    signature?: string;
    redactedData?: string;
    /** Gemini's signature on this thought summary. */
    thoughtSignature?: string;
  }>;
  /** Gemini's signature on this step's text, re-sent with it. */
  textThoughtSignature?: string;
  /**
   * OpenRouter's `reasoning_details` for this step, kept only when they are
   * Claude's signed blocks. Re-sent verbatim to the model that signed them
   * (`responseModel`), so the cached prefix survives the turn boundary (the
   * OpenRouter counterpart of `reasoningParts`).
   */
  openrouterReasoningDetails?: Array<NonNullable<ProviderOptions[string]>>;
  /** Model ID from the API response (assistant messages only) */
  responseModel?: string;
  /** Token usage from the API response (assistant messages only) */
  usage?: TokenUsage;
  /** Generation speed for the step that produced this message, when measurable */
  timing?: StepTiming;
  /** Per-message setting override (only present when user overrode the conversation default) */
  thinkingOverride?: string;
  /** True for a synthetic compaction summary that replaces older turns */
  isCompactionSummary?: boolean;
}

/** Token usage summary extracted from LanguageModelUsage */
export interface TokenUsage {
  inputTokens?: number;
  outputTokens?: number;
  reasoningTokens?: number;
  /** Cached input tokens read from a prompt cache (Anthropic + auto-caching providers) */
  cacheReadTokens?: number;
  /** Input tokens written to a prompt cache this request */
  cacheWriteTokens?: number;
  /** Context length the local model was loaded with when this step ran */
  contextLength?: number;
  /** The model that context length belongs to */
  contextModel?: string;
}

/**
 * Convert AI SDK LanguageModelUsage to our TokenUsage type.
 * @param sdkUsage - Usage data from the AI SDK
 * @param contextLength - The local model's loaded context length, if known
 * @param contextModel - The model that length belongs to
 * @returns Token usage summary
 */
export function toTokenUsage(
  sdkUsage: LanguageModelUsage,
  contextLength?: number,
  contextModel?: string,
): TokenUsage {
  const reasoning = sdkUsage.outputTokenDetails.reasoningTokens;
  const cacheRead = sdkUsage.inputTokenDetails.cacheReadTokens;
  const cacheWrite = sdkUsage.inputTokenDetails.cacheWriteTokens;

  return {
    inputTokens: sdkUsage.inputTokens ?? undefined,
    outputTokens: sdkUsage.outputTokens ?? undefined,
    ...(reasoning != null && reasoning > 0 && { reasoningTokens: reasoning }),
    ...(cacheRead != null && cacheRead > 0 && { cacheReadTokens: cacheRead }),
    ...(cacheWrite != null &&
      cacheWrite > 0 && { cacheWriteTokens: cacheWrite }),
    ...(contextLength != null && { contextLength, contextModel }),
  };
}

/** Generation speed for one step, limited to what the SDK could measure. */
export interface StepTiming {
  /** Milliseconds from the model call starting to its first generated chunk. */
  timeToFirstTokenMs?: number;
  /**
   * Output tokens over the whole model response, including the wait for the
   * first chunk. Tool execution is outside it. Not the rate after the first
   * chunk: a model that hides its reasoning and answers in one burst makes
   * that one read as tens of thousands.
   */
  outputTokensPerSecond?: number;
}

/** The `performance` fields of a step result that {@link toStepTiming} reads. */
export interface StepPerformance {
  timeToFirstOutputMs?: number | undefined;
  effectiveOutputTokensPerSecond?: number | undefined;
}

/**
 * Pull the two speeds worth showing out of a step's `performance`.
 *
 * The SDK divides by a duration that can be zero and clamps the resulting
 * Infinity to 0, so a 0 here means "couldn't measure", not "zero per second" —
 * drop it rather than show it.
 * @param performance - The `performance` field of a step result
 * @returns The usable timings, or undefined when neither is usable
 */
export function toStepTiming(
  performance: StepPerformance | undefined,
): StepTiming | undefined {
  const timeToFirstTokenMs = measured(performance?.timeToFirstOutputMs);
  const outputTokensPerSecond = measured(
    performance?.effectiveOutputTokensPerSecond,
  );

  if (timeToFirstTokenMs == null && outputTokensPerSecond == null) {
    return undefined;
  }

  return {
    ...(timeToFirstTokenMs != null && { timeToFirstTokenMs }),
    ...(outputTokensPerSecond != null && { outputTokensPerSecond }),
  };
}

/**
 * Derive a generation rate from a token count and how long it took.
 * @param outputTokens - Tokens generated
 * @param durationMs - Milliseconds the generation took
 * @returns Tokens per second, or undefined when either input is unusable
 */
export function tokensPerSecond(
  outputTokens: number | undefined,
  durationMs: number | undefined,
): number | undefined {
  const tokens = measured(outputTokens);
  const ms = measured(durationMs);

  return tokens != null && ms != null ? tokens / (ms / 1000) : undefined;
}

/**
 * Keep a measurement only when it is a finite, positive number.
 * @param value - Candidate measurement
 * @returns The value, or undefined when it can't be trusted
 */
function measured(value: number | undefined): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : undefined;
}

/**
 * Config a subagent worker runs under, resolved from the user's chosen
 * "Subagent preset". Carries the fields a preset can swap: provider/model baked
 * into `model`, thinking into `providerOptions`/`buildProviderOptions`,
 * `smallModelMode`, and `enabledTools` (the preset's toolset, when it saved one;
 * absent means the worker inherits the orchestrator's tools). The system
 * instruction is deliberately NOT here, so a worker always inherits it
 * (buildWorkerConfig). Absent on the orchestrator config = "inherit current
 * settings", the shipped phase-1 behavior.
 */
export interface SubagentConfigOverride {
  model: LanguageModel;
  smallModelMode: boolean;
  providerOptions?: ProviderOptions;
  buildProviderOptions?: (thinking: string) => ProviderOptions | undefined;
  /** The preset's captured toolset, used as-is (a sparse map — an absent key
   * means that tool keeps its default-enabled state downstream, same as applying
   * the preset in the picker; it does NOT carry over the orchestrator's explicit
   * disables). Absent = inherit the orchestrator's tools. buildWorkerConfig
   * always re-strips spawn_subagent over this map. */
  enabledTools?: Record<string, boolean>;
  /**
   * The notation this worker runs under — e.g. a stark worker doing drum work
   * for a bar|beat orchestrator. Reaches the worker through buildWorkerConfig's
   * `...subagentConfig` spread. Absent = inherit (the orchestrator's own value,
   * or the global when it has none). A stark worker should generate fresh
   * content or edit via `transforms`, not read-modify-write `notes`: stark
   * carries no probability, so a round trip through it drops any the
   * orchestrator authored.
   */
  notation?: Notation;
  /** The preset model's context length lookup; undefined clears the orchestrator's. */
  lookupContextLength?: () => Promise<number | undefined>;
}

/** Configuration for the AI SDK client */
export interface ChatClientConfig {
  model: LanguageModel;
  systemInstruction?: string;
  mcpUrl?: string;
  enabledTools?: Record<string, boolean>;
  /**
   * Small-model mode for THIS client's MCP requests, sent as a per-request
   * header so the server shrinks tool schemas and serves the basic skills
   * variant for this caller alone. A subagent worker inherits it from the
   * orchestrator config unless a chosen "Subagent preset" overrides it
   * (buildWorkerConfig applies subagentConfig), so a small-model worker gets the
   * reduced context even while the orchestrator runs full-strength.
   */
  smallModelMode?: boolean;
  /**
   * Notation for THIS client's MCP requests, sent as a per-request header. It
   * picks both the notation the skills teach and the one the server parses and
   * formats clip notes in, so the two can never disagree. Absent = the device's
   * global notation setting, which is what the main chat uses; a worker gets its
   * own only when a subagent preset supplies one (buildWorkerConfig).
   */
  notation?: Notation;
  providerOptions?: ProviderOptions;
  /** Most images one request may carry. Absent = MAX_REQUEST_IMAGES. */
  maxRequestImages?: number;
  /** Recompute provider options for a given thinking level (used for mid-conversation overrides) */
  buildProviderOptions?: (thinking: string) => ProviderOptions | undefined;
  chatHistory?: ChatMessage[];
  /**
   * The user's per-turn tool-step budget, for streamText's stopWhen. Absent =
   * DEFAULT_MAX_TOOL_STEPS. A worker inherits it from the orchestrator config it
   * was cloned from, so every level of a turn runs on the same number.
   */
  maxSteps?: number;
  /**
   * Preset-derived config a spawned worker runs under (model/inference + the
   * preset's toolset when it saved one). Set on the orchestrator config when the
   * user picked a "Subagent preset"; read only by buildWorkerConfig,
   * which layers it over the cloned orchestrator config. Absent = the worker
   * inherits the orchestrator's config. This tracks the CURRENT global
   * preference — it is deliberately not locked per conversation, so continuing a
   * restored conversation spawns workers under whatever preset is selected now.
   */
  subagentConfig?: SubagentConfigOverride;
  /**
   * Reads the local model's loaded context length, stored on each step's
   * usage. Absent for cloud providers.
   */
  lookupContextLength?: () => Promise<number | undefined>;
}
