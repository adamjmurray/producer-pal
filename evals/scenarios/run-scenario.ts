// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Scenario runner - executes evaluation scenarios against Ableton Live
 */

import { styleText } from "node:util";
import { formatScenarioHeader, orange } from "#evals/chat/shared/formatting.ts";
import { type ThinkingLevel } from "#evals/chat/shared/types.ts";
import {
  type ConfigOptions,
  resetConfig,
  setConfig,
  useScratchConfig,
} from "#evals/shared/config.ts";
import { type SavedConversation } from "#evals/conversations/saved-conversation.ts";
import {
  fetchLocalModelInfo,
  type LocalModelInfo,
} from "./run-scenario/local-model/local-model-info.ts";
import { MCP_URL } from "#evals/shared/mcp-url.ts";
import { type StatelessMcpServer } from "#src/mcp-server/helpers/http/stateless-mcp.ts";
import { SYSTEM_INSTRUCTION } from "#src/shared/config.ts";
import {
  createEvalSession,
  getDefaultModel,
  type EvalSession,
} from "./eval-session.ts";
import { isQuietMode } from "./helpers/quiet-mode.ts";
import { openLiveSetWithRecovery } from "./helpers/open-live-set/open-live-set-recovery.ts";
import { type RunEnv } from "./run-env/run-env.ts";
import { clearProjectContextBackup } from "./run-scenario/clear-project-context-backup.ts";
import { startToolOverrideProxy } from "./run-scenario/tool-override-proxy.ts";
import {
  computeTotalUsage,
  runMessageTurns,
  TurnTransportError,
} from "./run-scenario/message-turns.ts";
import {
  mergeConfigs,
  resolveLiveSetPath,
} from "./run-scenario/scenario-config.ts";
import { type DeciderSettings } from "./helpers/judge/decider-first-judge.ts";
import {
  runAllAssertions,
  type JudgeOverride,
} from "./helpers/scenario-sections.ts";
import {
  type EvalScenario,
  type EvalScenarioResult,
  type EvalTurnResult,
  type EvalProvider,
} from "./types.ts";
import { errorMessage } from "#src/shared/error-message.ts";

export interface RunScenarioOptions {
  provider: EvalProvider;
  model?: string;
  skipLiveSetOpen?: boolean;
  judgeOverride?: JudgeOverride;
  /** The active run environment (CLI-driven), applied via setConfig. */
  runEnv: RunEnv;
  /** Label for the run environment (see `envLabel`), used in output/results. */
  envLabel: string;
  usage?: boolean;
  /** Max output tokens per model call; absent uses the provider's default. */
  outputTokens?: number;
  /** Thinking level for the model's turns; absent keeps the provider default. */
  thinking?: ThinkingLevel;
  skipJudge?: boolean;
  /** Judge with the decider first, escalating to the LLM judge (see `--decider`). */
  decider?: DeciderSettings;
  /** Skip the post-failure self-reflection turn (default: inject one). */
  skipReflection?: boolean;
  /** Seed the opening connect turn instead of paying the model for it
   *  (default: true). See `seed-connect.ts`. */
  seedConnect?: boolean;
}

/**
 * Run a single evaluation scenario
 *
 * @param scenario - The scenario to run
 * @param options - Run options including provider/model
 * @returns Scenario result with turns, assertions, and pass/fail status
 */
export async function runScenario(
  scenario: EvalScenario,
  options: RunScenarioOptions,
): Promise<EvalScenarioResult> {
  const { provider, model, skipLiveSetOpen, judgeOverride } = options;
  const startTime = Date.now();
  const turns: EvalTurnResult[] = [];
  let session: EvalSession | null = null;
  let proxy: StatelessMcpServer | null = null;
  const instructions =
    scenario.instructions === null
      ? undefined
      : (scenario.instructions ?? SYSTEM_INSTRUCTION);
  const liveSetPath = resolveLiveSetPath(scenario.liveSet);

  try {
    clearProjectContextBackup(liveSetPath);

    // 1. Open Live Set and wait for MCP
    if (!skipLiveSetOpen) {
      await openScenarioLiveSet(liveSetPath);
    }

    // 2. Apply the run environment (CLI-driven) merged with scenario-bound config
    const mergedConfig = mergeConfigs(scenario.config, options.runEnv);

    await setConfig(mergedConfig);
    await useScratchConfig();

    // 3. Create evaluation session
    const effectiveModel = model ?? getDefaultModel(provider);

    logScenarioHeader(
      scenario,
      provider,
      effectiveModel,
      options.envLabel,
      options.thinking,
    );

    proxy = await startProxy(
      scenario,
      mergedConfig.smallModelMode === true,
      provider,
    );

    session = await createEvalSession({
      provider,
      model,
      instructions,
      usage: options.usage,
      thinking: options.thinking,
      outputTokens: options.outputTokens,
      ...(proxy != null && { mcpUrl: proxy.url }),
      sampleAudio: scenario.sampleAudio ?? false,
    });

    // 3b. Scenario-specific setup (e.g. clear stale clip slots, so a run
    // against an already-open Live Set still starts clean)
    await scenario.setup?.(session.mcpClient);

    // 4. Run each message turn
    await runMessageTurns(
      scenario,
      session,
      turns,
      options.seedConnect ?? true,
    );

    // 5. Run all assertions (correctness, efficiency, judge)
    const assertionResults = await runAllAssertions(
      scenario,
      turns,
      session,
      provider,
      judgeOverride,
      options.skipJudge ?? false,
      options.skipReflection ?? false,
      options.decider,
    );

    const totalDurationMs = Date.now() - startTime;
    const localModel = await localModelFor(provider, model);
    const conversation = trialConversation(session, {
      options,
      model: effectiveModel,
      instructions,
      scenario,
      config: mergedConfig,
    });

    return {
      scenario,
      configProfileId: options.envLabel,
      instructions,
      ...thinkingField(options.thinking),
      turns,
      assertions: assertionResults,
      totalDurationMs,
      totalUsage: computeTotalUsage(turns),
      ...(localModel && { localModel }),
      ...(conversation != null && { conversation }),
    };
  } catch (error) {
    // An errored run still records the build it ran on.
    const localModel = await localModelFor(provider, model);

    return {
      scenario,
      configProfileId: options.envLabel,
      instructions,
      ...thinkingField(options.thinking),
      turns,
      assertions: [],
      totalDurationMs: Date.now() - startTime,
      error: errorMessage(error),
      ...(localModel && { localModel }),
      ...(error instanceof TurnTransportError && { infraError: true }),
    };
  } finally {
    if (session) {
      // Scenario-specific cleanup, while the MCP session is still usable, of
      // state resetConfig() below knows nothing about. Swallow failures — the
      // scenario result is already determined and must not be masked.
      try {
        await scenario.teardown?.(session.mcpClient);
      } catch (error) {
        console.warn(
          styleText(
            "yellow",
            `teardown failed for "${scenario.id}": ${errorMessage(error)}`,
          ),
        );
      }

      await session.close();
    }

    await resetAfterScenario(proxy, liveSetPath);
  }
}

/**
 * @param scenario - The scenario being run
 * @param smallModelMode - Whether small-model mode is on for the run
 * @param provider - LLM provider being used
 * @returns The scenario's tool-override proxy, or null when it has no overrides
 */
async function startProxy(
  scenario: EvalScenario,
  smallModelMode: boolean,
  provider: EvalProvider,
): Promise<StatelessMcpServer | null> {
  return scenario.toolOverrides == null
    ? null
    : await startToolOverrideProxy(
        MCP_URL,
        scenario.toolOverrides,
        smallModelMode,
        provider,
        scenario.sampleAudio,
      );
}

/**
 * The local model build a run used. Never throws: the server may be the very
 * thing that failed, and this must not mask the run's own error.
 *
 * @param provider - LLM provider being used
 * @param model - Model the run asked for, if any
 * @returns Build details, or undefined for a non-local run or when unavailable
 */
async function localModelFor(
  provider: EvalProvider,
  model: string | undefined,
): Promise<LocalModelInfo | undefined> {
  if (provider !== "local") {
    return undefined;
  }

  try {
    return await fetchLocalModelInfo(model ?? getDefaultModel(provider));
  } catch {
    return undefined;
  }
}

/**
 * Undo what a scenario changed outside its MCP session. Failures are only
 * logged: the scenario result is already determined.
 *
 * @param proxy - The scenario's tool-override proxy, if it had one
 * @param liveSetPath - Path to the scenario's .als file
 */
async function resetAfterScenario(
  proxy: StatelessMcpServer | null,
  liveSetPath: string,
): Promise<void> {
  try {
    await proxy?.close();
  } catch {
    // Nothing left to serve
  }

  try {
    await resetConfig();
  } catch {
    // Ignore reset errors
  }

  try {
    clearProjectContextBackup(liveSetPath);
  } catch (error) {
    console.warn(
      styleText(
        "yellow",
        `could not delete the project context backup: ${errorMessage(error)}`,
      ),
    );
  }
}

/**
 * Print the scenario header, plus optional environment/instructions context lines.
 *
 * @param scenario - The scenario being run
 * @param provider - LLM provider being used
 * @param effectiveModel - Resolved model id
 * @param label - Active run-environment label ("default" is hidden)
 * @param thinking - Thinking level, when one was set
 */
function logScenarioHeader(
  scenario: EvalScenario,
  provider: EvalProvider,
  effectiveModel: string,
  label: string,
  thinking: ThinkingLevel | undefined,
): void {
  console.log(
    formatScenarioHeader(
      scenario.id,
      scenario.description,
      provider,
      effectiveModel,
    ),
  );

  if (label !== "default") {
    console.log(`${orange("|")} ${styleText("gray", "Environment:")} ${label}`);
  }

  if (thinking != null) {
    console.log(`${orange("|")} ${styleText("gray", "Thinking:")} ${thinking}`);
  }

  const instructionsLabel =
    scenario.instructions !== undefined
      ? scenario.instructions == null
        ? "none"
        : "custom"
      : "default";

  console.log(
    `${orange("|")} ${styleText("gray", "Instructions:")} ${instructionsLabel}`,
  );
}

/**
 * @param thinking - Thinking level, when one was set
 * @returns The result field recording it, or nothing
 */
function thinkingField(thinking: ThinkingLevel | undefined): {
  thinking?: string;
} {
  return thinking == null ? {} : { thinking };
}

/**
 * Open the scenario's Live Set and wait for MCP.
 *
 * @param liveSetPath - Path to the .als file
 */
async function openScenarioLiveSet(liveSetPath: string): Promise<void> {
  if (!isQuietMode()) {
    console.log("\n" + styleText("gray", "Opening Live Set: " + liveSetPath));
  }

  await openLiveSetWithRecovery(liveSetPath);
}

/**
 * The trial's whole conversation and what it ran with, for `chat --resume`.
 *
 * @param session - The trial's session
 * @param trial - What the trial ran with
 * @param trial.options - The run options
 * @param trial.model - The model that ran
 * @param trial.instructions - The system instructions, if any
 * @param trial.scenario - The scenario that ran
 * @param trial.config - The server config the trial set
 * @returns The conversation, or null when there is none to save
 */
function trialConversation(
  session: EvalSession,
  trial: {
    options: RunScenarioOptions;
    model: string;
    instructions: string | undefined;
    scenario: EvalScenario;
    config: ConfigOptions;
  },
): SavedConversation | null {
  const messages = session.history?.();
  const agentSession = session.agentSession?.();

  if (messages == null && agentSession == null) {
    return null;
  }

  const { provider, thinking, outputTokens } = trial.options;
  // "" = none, so a scenario without instructions doesn't resume on the
  // default. On an agent CLI, none means the CLI's own prompt: the resume's
  // default too.
  const instructions =
    agentSession == null ? (trial.instructions ?? "") : trial.instructions;

  return {
    version: 1,
    provider,
    model: trial.model,
    ...(provider === "local" && { baseUrl: process.env.LOCAL_BASE_URL }),
    ...(instructions != null && { instructions }),
    scenarioId: trial.scenario.id,
    ...(thinking != null && { thinking }),
    ...(outputTokens != null && { outputTokens }),
    config: trial.config,
    ...(trial.scenario.sampleAudio != null && {
      sampleAudio: trial.scenario.sampleAudio,
    }),
    ...(messages != null && { messages }),
    ...(agentSession != null && { agentSession }),
  };
}

export { type JudgeOverride };
