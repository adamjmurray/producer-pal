// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type EvalSession } from "#evals/scenarios/eval-session.ts";
import { reasoningFields } from "#evals/chat/shared/reasoning-fields.ts";
import { logTurnStart } from "#evals/scenarios/helpers/turn-logging.ts";
import { isQuietMode } from "#evals/scenarios/helpers/quiet-mode.ts";
import { MCP_URL } from "#evals/shared/mcp-url.ts";
import { PROVIDER_CONFIGS } from "#evals/shared/provider-configs.ts";
import { type TokenUsage } from "#webui/chat/sdk/types.ts";
import { connectMcp } from "../mcp.ts";
import { printStepUsage } from "../shared/formatting.ts";
import { type ThinkingLevel, type TurnResult } from "../shared/types.ts";
import { spawnAgentCli } from "./agent-cli-spawn.ts";
import { StepBudgetError, StoppedTurnError } from "./agent-cli-step-budget.ts";
import { turnTiming } from "./agent-cli-stream.ts";
import {
  agentCliEffort,
  type AgentCliTransport,
  DEFAULT_AGENT_CLI_SYSTEM_PROMPT,
} from "./agent-cli-transport.ts";
import { formatAgentTurn } from "./format-agent-turn.ts";

export interface AgentCliSessionOptions {
  instructions?: string;
  mcpUrl?: string;
  /** Turn sample audio on for the model (see `EvalScenario.sampleAudio`). */
  sampleAudio?: boolean;
  model?: string;
  /** Thinking level to run the eval turns at (never the judge). Throws when the
   *  CLI can't express it; callers check up front. Absent keeps the CLI's own
   *  default. */
  thinking?: ThinkingLevel;
  /** Print per-turn token usage (the CLI's -u/--usage flag). */
  usage?: boolean;
  /**
   * Print the turn preamble — header, user message, assistant label. Defaults
   * to true. The chat CLI turns it off because it prints its own, and printing
   * both would echo every prompt twice.
   */
  logTurns?: boolean;
  /** Continue this saved session instead of starting a new one. */
  resume?: AgentCliSessionRef;
}

/** A conversation the CLI keeps on disk: its id, and the folder it ran in
 *  (Claude Code files sessions by folder, so a resume must run there). */
export interface AgentCliSessionRef {
  sessionId: string;
  sessionDir: string;
}

/**
 * Create a multi-turn agent-CLI session backed by Producer Pal's MCP server.
 *
 * Each turn is a fresh subprocess; continuity comes from replaying the session
 * id the CLI reported on the previous turn, so the CLI — not this process —
 * owns the conversation history.
 *
 * @param transport - Transport describing the CLI to drive
 * @param options - Model, instructions, and optional MCP URL
 * @returns Eval session compatible with the scenario runner
 */
export async function createAgentCliSession(
  transport: AgentCliTransport,
  options: AgentCliSessionOptions,
): Promise<EvalSession> {
  const model =
    options.model ?? PROVIDER_CONFIGS[transport.provider].defaultModel;
  const mcpUrl = options.mcpUrl ?? MCP_URL;
  const sampleAudio = options.sampleAudio ?? false;
  const instructions = options.instructions ?? DEFAULT_AGENT_CLI_SYSTEM_PROMPT;
  const effort = resolveEffort(transport, options.thinking);
  const { sessionDir, createdDir } = await openSessionDir(
    transport,
    options.resume,
  );
  const instructionsFile = join(sessionDir, "instructions.md");

  let mcpClient: Awaited<ReturnType<typeof connectMcp>>["client"];
  let preparedArgs: string[];

  try {
    await writeFile(instructionsFile, instructions, "utf8");
    preparedArgs =
      (await transport.prepareArgs?.(transport, sessionDir, {
        instructions,
        mcpUrl,
        sampleAudio,
      })) ?? [];
    ({ client: mcpClient } = await connectMcp(mcpUrl));
  } catch (error) {
    await removeDir(createdDir);
    throw error;
  }

  let sessionId = options.resume?.sessionId;
  let prevUsage: TokenUsage | undefined;

  return {
    mcpClient,
    sendMessage: async (
      message: string,
      turnNumber: number,
    ): Promise<TurnResult> => {
      if (options.logTurns !== false) {
        logTurnStart(turnNumber, message);
      }

      const args = transport.buildTurnArgs({
        instructions,
        instructionsFile,
        mcpUrl,
        sampleAudio,
        model,
        preparedArgs,
        ...(effort != null ? { effort } : {}),
        ...(sessionId != null ? { resumeSessionId: sessionId } : {}),
      });
      const startedAt = performance.now();
      const stdout = await spawnTurn(transport, args, message, sessionDir);
      const elapsedMs = performance.now() - startedAt;
      const parsed = transport.parseStream(stdout, sessionDir);

      await checkTurn(transport, parsed.sessionId);
      // A transport that reports its own model time wins. Otherwise fall back
      // to the wall clock, which also covers CLI startup and tool execution, so
      // it reads lower than the model actually generated.
      const timing =
        parsed.timing ?? turnTiming(parsed.usage?.outputTokens, elapsedMs);

      // eslint-disable-next-line require-atomic-updates -- turns run sequentially
      if (parsed.sessionId != null) {
        sessionId = parsed.sessionId;
      }

      const usage = options.usage === true ? parsed.usage : undefined;

      if (!isQuietMode()) {
        process.stdout.write(formatAgentTurn(parsed, usage != null));
      }

      if (usage != null) {
        // These CLIs report usage once per turn, not per step, so there is one
        // line per turn rather than one per tool round-trip.
        printStepUsage(usage, prevUsage, true, timing);
        prevUsage = usage;
      }

      return {
        text: parsed.text,
        toolCalls: parsed.toolCalls,
        ...reasoningFields(parsed),
        ...(parsed.usage != null
          ? { stepUsages: [parsed.usage], stepTimings: [timing ?? {}] }
          : {}),
      };
    },
    agentSession: () =>
      sessionId == null ? undefined : { sessionId, sessionDir },
    close: async () => {
      try {
        await mcpClient.close();
      } finally {
        await removeDir(createdDir);
      }
    },
  };
}

/**
 * Make the folder the CLI runs in: a new temp folder, or a resumed session's
 * own folder, recreated when it's gone.
 *
 * @param transport - Transport describing the CLI
 * @param resume - The session to continue, if any
 * @returns The folder, and what this call created there (to remove on close)
 */
async function openSessionDir(
  transport: AgentCliTransport,
  resume: AgentCliSessionRef | undefined,
): Promise<{ sessionDir: string; createdDir: string | undefined }> {
  if (resume == null) {
    const sessionDir = await mkdtemp(join(tmpdir(), transport.tmpPrefix));

    return { sessionDir, createdDir: sessionDir };
  }

  // Never remove a folder that was already there.
  const createdDir = await mkdir(resume.sessionDir, { recursive: true });

  return { sessionDir: resume.sessionDir, createdDir };
}

/**
 * @param dir - A folder this session created, if any
 */
async function removeDir(dir: string | undefined): Promise<void> {
  if (dir != null) {
    await rm(dir, { recursive: true, force: true });
  }
}

/**
 * @param transport - Transport describing the CLI
 * @param thinking - Requested thinking level, if any
 * @returns The CLI's effort value, or undefined when no level was requested
 * @throws Error when the CLI can't express the level
 */
function resolveEffort(
  transport: AgentCliTransport,
  thinking: ThinkingLevel | undefined,
): string | undefined {
  if (thinking == null) {
    return undefined;
  }

  const effort = agentCliEffort(transport, thinking);

  if (effort == null) {
    throw new Error(
      `${transport.label} can't run at thinking level "${thinking}"`,
    );
  }

  return effort;
}

/**
 * Fail the turn on a problem the transport finds after it ends.
 *
 * @param transport - Transport describing the CLI
 * @param sessionId - The session id the turn reported, if any
 * @throws Error when the transport reports a problem
 */
async function checkTurn(
  transport: AgentCliTransport,
  sessionId: string | undefined,
): Promise<void> {
  if (transport.checkTurn == null || sessionId == null) {
    return;
  }

  const problem = await transport.checkTurn(sessionId);

  if (problem != null) {
    throw new Error(`${transport.label} error: ${problem}`);
  }
}

/**
 * Run one turn's CLI. When the step budget stops it, throw the turn as far as
 * it got, so the result shows what the model was doing.
 *
 * @param transport - Transport describing the CLI
 * @param args - CLI arguments for the turn
 * @param message - The user message
 * @param cwd - The session's working directory
 * @returns The CLI's JSONL stdout
 */
async function spawnTurn(
  transport: AgentCliTransport,
  args: string[],
  message: string,
  cwd: string,
): Promise<string> {
  try {
    return await spawnAgentCli(transport, args, message, { cwd });
  } catch (error) {
    if (!(error instanceof StepBudgetError)) {
      throw error;
    }

    const partial = transport.parseStream(error.stdout);

    throw new StoppedTurnError(error.message, {
      text: partial.text,
      toolCalls: partial.toolCalls,
      ...reasoningFields(partial),
    });
  }
}
