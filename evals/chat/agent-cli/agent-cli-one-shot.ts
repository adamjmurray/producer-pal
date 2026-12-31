// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnAgentCli } from "./agent-cli-spawn.ts";
import { type AgentCliTransport } from "./agent-cli-transport.ts";

export interface AgentCliOneShotInput {
  prompt: string;
  /** System instructions. */
  instructions: string;
  /** Friendly alias or explicit model id. */
  model: string;
  /** The CLI's reasoning-effort value; absent keeps its default. */
  effort?: string;
}

/**
 * Ask an agent CLI for one reply, with no tools and no session to resume.
 *
 * @param transport - Transport describing the CLI to drive
 * @param input - Prompt, instructions, model and effort
 * @returns The reply text, trimmed
 */
export async function runAgentCliOneShot(
  transport: AgentCliTransport,
  input: AgentCliOneShotInput,
): Promise<string> {
  const { prompt, instructions, model, effort } = input;
  const workingDir = await mkdtemp(join(tmpdir(), "producer-pal-one-shot-"));
  const instructionsFile = join(workingDir, "instructions.md");

  try {
    await writeFile(instructionsFile, instructions, "utf8");
    const args = transport.buildJudgeArgs({
      instructions,
      instructionsFile,
      model,
      effort,
      preparedArgs:
        (await transport.prepareArgs?.(transport, workingDir, {
          instructions,
        })) ?? [],
    });
    const stdout = await spawnAgentCli(transport, args, prompt, {
      cwd: workingDir,
    });

    return transport.parseStream(stdout, workingDir).text.trim();
  } finally {
    await rm(workingDir, { recursive: true, force: true });
  }
}
