// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Running a scenario's message turns and grading them: one turn at a time, then
 * the correctness assertions, their judge summaries, and the run's token total.
 */

import { styleText } from "node:util";
import { type Client } from "@modelcontextprotocol/sdk/client/index.js";
import { type TokenUsage } from "#webui/chat/sdk/types.ts";
import {
  assertCustom,
  assertTokenUsage,
  assertToolCalled,
  assertState,
  assertResponseContains,
  type CheckSummary,
} from "../assertions/index.ts";
import { type EvalSession } from "../eval-session.ts";
import { assertionLabel } from "../helpers/json-results/assertion-label.ts";
import {
  isStepBudgetStop,
  StoppedTurnError,
} from "#evals/chat/agent-cli/agent-cli-step-budget.ts";
import { isContextOverflow } from "./context-overflow.ts";
import { reasoningFields } from "#evals/chat/shared/reasoning-fields.ts";
import { type TurnResult } from "#evals/chat/shared/types.ts";
import { isQuietMode } from "../helpers/quiet-mode.ts";
import {
  seedConnectTurn,
  shouldSeedConnect,
} from "../helpers/seed-connect/seed-connect.ts";
import {
  type EvalAssertion,
  type EvalAssertionResult,
  type EvalScenario,
  type EvalTurnResult,
} from "../types.ts";

/**
 * A turn that ended in a transport or provider error (refused, bad key, server
 * failure, dropped connection). The model never answered, so the run is an
 * infra error, not a graded fail.
 */
export class TurnTransportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TurnTransportError";
  }
}

/**
 * A turn the model server refused because the input outgrew its context
 * window. Not a transport error: the model's doing, so the run is a graded
 * fail.
 */
export class ContextOverflowError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ContextOverflowError";
  }
}

/**
 * Run the scenario's message turns, appending one result per turn.
 *
 * The opening connect turn is seeded when the scenario allows it and the
 * transport supports it — see `seed-connect.ts` for why, and for the fallback
 * to a real turn.
 *
 * @param scenario - The scenario being run
 * @param session - Active evaluation session
 * @param turns - Turn results, appended in place
 * @param seedConnect - Whether connect-turn seeding is enabled for this run
 */
export async function runMessageTurns(
  scenario: EvalScenario,
  session: EvalSession,
  turns: EvalTurnResult[],
  seedConnect: boolean,
): Promise<void> {
  const seedFirst =
    shouldSeedConnect(scenario, seedConnect) && session.seedTurn != null;

  for (const [i, message] of scenario.messages.entries()) {
    if (i === 0 && seedFirst) {
      // Narrowing: `seedFirst` already established `seedTurn` is present.
      const seedable = session as EvalSession & {
        seedTurn: NonNullable<EvalSession["seedTurn"]>;
      };

      turns.push(await seedConnectTurn(seedable, message));

      if (!isQuietMode()) {
        console.log("\n" + styleText("gray", `Turn 1 (seeded): ${message}`));
      }

      continue;
    }

    const turnStart = Date.now();
    let turnResult: TurnResult;

    try {
      turnResult = await session.sendMessage(message, i + 1);
    } catch (error) {
      // Keep what a stopped turn did, so the result shows why it ran away.
      if (error instanceof StoppedTurnError) {
        turns.push(toEvalTurn(i, message, error.turn, turnStart));
      }

      throw error;
    }

    turns.push(toEvalTurn(i, message, turnResult, turnStart));

    // The AI SDK reports a failed request as a turn error, not a throw. Later
    // turns would fail too, and grading them would score an outage. Only the
    // agent CLIs report a step-budget stop (the model looping), and they throw.
    // A context overflow stops the run too (later turns would overflow), but it
    // is the model's doing, so it is not a transport error.
    if (turnResult.error != null && !isStepBudgetStop(turnResult.error)) {
      throw isContextOverflow(turnResult.error)
        ? new ContextOverflowError(turnResult.error)
        : new TurnTransportError(turnResult.error);
    }
  }
}

/**
 * Record one model turn for grading.
 *
 * @param turnIndex - The turn's index in the scenario
 * @param userMessage - The message the turn answered
 * @param turnResult - What the session returned
 * @param turnStart - When the turn started (ms since epoch)
 * @returns The turn as the runner stores it
 */
export function toEvalTurn(
  turnIndex: number,
  userMessage: string,
  turnResult: TurnResult,
  turnStart: number,
): EvalTurnResult {
  return {
    turnIndex,
    userMessage,
    assistantResponse: turnResult.text,
    toolCalls: turnResult.toolCalls,
    durationMs: Date.now() - turnStart,
    stepUsages: turnResult.stepUsages,
    stepTimings: turnResult.stepTimings,
    ...reasoningFields(turnResult),
  };
}

/**
 * Run a single correctness assertion (non-LLM judge)
 *
 * @param assertion - The assertion to evaluate
 * @param turns - Completed conversation turns
 * @param mcpClient - MCP client for state assertions
 * @returns Assertion result
 */
export async function runCorrectnessAssertion(
  assertion: EvalAssertion,
  turns: EvalTurnResult[],
  mcpClient: Client,
): Promise<EvalAssertionResult> {
  switch (assertion.type) {
    case "tool_called":
      return assertToolCalled(assertion, turns);
    case "state":
      return await assertState(assertion, turns, mcpClient);
    case "response_contains":
      return assertResponseContains(assertion, turns);
    case "custom":
      return assertCustom(assertion, turns);
    case "token_usage":
      return assertTokenUsage(assertion, turns);
    default:
      return {
        assertion,
        earned: 0,
        // maxScore 0 would score as a pass (earned === maxScore).
        maxScore: 1,
        message: `Unknown assertion type: ${(assertion as EvalAssertion).type}`,
      };
  }
}

/**
 * Convert correctness assertion results to check summaries for the judge prompt
 *
 * @param results - Correctness assertion results
 * @returns Array of check summaries
 */
export function toCheckSummaries(
  results: EvalAssertionResult[],
): CheckSummary[] {
  return results.map((r) => ({
    pass: r.earned === r.maxScore,
    label: assertionLabel(r.assertion),
    message: r.message,
  }));
}

/**
 * Sum token usage across all steps of all turns.
 *
 * @param turns - Completed conversation turns with step usage data
 * @returns Total usage, or undefined if no usage data
 */
export function computeTotalUsage(
  turns: EvalTurnResult[],
): TokenUsage | undefined {
  let input = 0;
  let output = 0;
  let reasoning = 0;
  let hasUsage = false;

  for (const turn of turns) {
    for (const step of turn.stepUsages ?? []) {
      hasUsage = true;
      input += step.inputTokens ?? 0;
      output += step.outputTokens ?? 0;
      reasoning += step.reasoningTokens ?? 0;
    }
  }

  if (!hasUsage) {
    return undefined;
  }

  return {
    inputTokens: input,
    outputTokens: output,
    ...(reasoning > 0 && { reasoningTokens: reasoning }),
  };
}
