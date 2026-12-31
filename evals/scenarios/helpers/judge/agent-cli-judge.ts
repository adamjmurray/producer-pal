// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { runAgentCliOneShot } from "#evals/chat/agent-cli/agent-cli-one-shot.ts";
import { type AgentCliTransport } from "#evals/chat/agent-cli/agent-cli-transport.ts";
import {
  finishJudgeOutput,
  printJudgeChunk,
  printJudgeHeader,
} from "./judge-output.ts";

/**
 * Run an isolated agent-CLI subscription model as the LLM judge.
 *
 * @param transport - Transport describing the CLI to drive
 * @param prompt - Evaluation prompt
 * @param systemPrompt - Judge instructions
 * @param judgeModel - Friendly alias or explicit model ID
 * @param criteria - Criteria shown in console output
 * @param effort - The CLI's reasoning-effort value; absent keeps its default
 * @returns Raw judge response
 */
export async function callAgentCliJudge(
  transport: AgentCliTransport,
  prompt: string,
  systemPrompt: string,
  judgeModel: string,
  criteria: string,
  effort?: string,
): Promise<string> {
  printJudgeHeader(transport.provider, judgeModel, criteria);

  const text = await runAgentCliOneShot(transport, {
    prompt,
    instructions: systemPrompt,
    model: judgeModel,
    effort,
  });

  printJudgeChunk(text);
  finishJudgeOutput();

  return text;
}
