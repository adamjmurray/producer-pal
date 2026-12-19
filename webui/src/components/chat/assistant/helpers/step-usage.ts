// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { type StepTiming, type TokenUsage } from "#webui/chat/sdk/types";
import { type UIPart } from "#webui/types/messages";

/** Context use (percent) that turns the label amber. */
export const CONTEXT_WARN_PERCENT = 70;

/** Context use (percent) that turns it red and points at compaction. */
export const CONTEXT_FULL_PERCENT = 90;

/** One step of a message: its usage, and whether it showed reasoning. */
export interface RecordedStep {
  usage: TokenUsage;
  thought: boolean;
}

/** The step a label compares with, and what the next request may leave out. */
export interface PrevStep {
  usage: TokenUsage;
  /** See {@link leftOutNextTurn}; 0 within a turn. */
  leftOut: number;
}

/**
 * How full the local model's context window was at the end of a step: its
 * input plus what it wrote, since both fill the window.
 * @param usage - The step's usage
 * @returns Whole percent, or undefined when the window size is unknown
 */
export function contextPercent(usage: TokenUsage): number | undefined {
  const { inputTokens, outputTokens, contextLength } = usage;

  return contextLength != null && inputTokens != null
    ? Math.round(((inputTokens + (outputTokens ?? 0)) / contextLength) * 100)
    : undefined;
}

/**
 * Whether a local server likely cut the history to fit: the input fell to or
 * below what the step before it sent, less what this request leaves out on
 * purpose. Only compares steps whose window size is known, so cloud models
 * never warn, and steps of one model: another model counts the same history
 * differently.
 * @param usage - The step's usage
 * @param prev - The step before it, if any (none across a compaction)
 * @returns True when the history was probably cut
 */
export function looksTruncated(
  usage: TokenUsage,
  prev: PrevStep | undefined,
): boolean {
  if (prev == null) {
    return false;
  }

  const { usage: before, leftOut } = prev;

  return (
    usage.contextLength != null &&
    before.contextLength != null &&
    usage.contextModel === before.contextModel &&
    usage.inputTokens != null &&
    before.inputTokens != null &&
    usage.inputTokens <= before.inputTokens - leftOut
  );
}

/**
 * The most a new turn's input can fall below the last step of the turn before
 * without a cut. Within a turn each step's reasoning goes back to the server,
 * but a new turn leaves it out. Counts the whole output of each earlier step
 * that reasoned, since not every server reports reasoning tokens.
 * @param earlierSteps - The previous turn's steps before its last
 * @returns Tokens the new turn may leave out
 */
export function leftOutNextTurn(earlierSteps: RecordedStep[]): number {
  return earlierSteps.reduce(
    (sum, step) => sum + (step.thought ? (step.usage.outputTokens ?? 0) : 0),
    0,
  );
}

/**
 * The steps closed by a message's step-usage parts. A step's reasoning comes
 * before its text and tools, and the step ends at its step-usage part.
 * @param parts - The message's parts
 * @returns Each step's usage and whether it showed reasoning, in order
 */
export function recordedSteps(parts: UIPart[]): RecordedStep[] {
  const steps: RecordedStep[] = [];
  let thought = false;

  for (const part of parts) {
    if (part.type === "thought") {
      thought = true;
    } else if (part.type === "step-usage") {
      steps.push({ usage: part.usage, thought });
      thought = false;
    }
  }

  return steps;
}

/**
 * Format the generation-speed tail of a usage label.
 * @param timing - Step timing, or undefined when nothing was measurable
 * @returns Something like " · 42 tok/s · 1.2s to first token", or ""
 */
export function formatStepTiming(timing: StepTiming | undefined): string {
  const parts: string[] = [];

  if (timing?.outputTokensPerSecond != null) {
    parts.push(`${Math.round(timing.outputTokensPerSecond)} tok/s`);
  }

  if (timing?.timeToFirstTokenMs != null) {
    parts.push(`${formatDuration(timing.timeToFirstTokenMs)} to first token`);
  }

  return parts.map((part) => ` · ${part}`).join("");
}

/**
 * Format a millisecond duration for a usage label.
 * @param ms - Duration in milliseconds
 * @returns Whole milliseconds under a second, else seconds to one decimal
 */
function formatDuration(ms: number): string {
  return ms < 1000 ? `${Math.round(ms)}ms` : `${(ms / 1000).toFixed(1)}s`;
}
