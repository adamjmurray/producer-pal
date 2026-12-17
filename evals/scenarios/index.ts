#!/usr/bin/env node
// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * CLI for running Producer Pal evaluation scenarios
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Command } from "commander";
import "#evals/shared/install-fetch-dispatcher.ts";
import { collapseStdoutNewlines } from "#evals/chat/shared/collapse-stdout-newlines.ts";
import { applyContextOrExit } from "#evals/shared/local-context/apply-context-to-models.ts";
import { listModels } from "#evals/shared/list-models.ts";
import { parseContextTokens } from "#evals/shared/local-context/parse-context-tokens.ts";
import {
  LIST_MODELS_HINT,
  type ModelSpec,
  parseModelArgOrExit,
} from "#evals/shared/parse-model-arg.ts";
import { parseOutputTokens } from "./run-env/parse-output-tokens.ts";
import {
  parseJudgeThinking,
  parseThinkingArgs,
  renameThinkingModels,
  type ThinkingByModel,
} from "./run-env/parse-thinking-arg.ts";
import { DEFAULT_JUDGE_MODEL } from "#evals/shared/provider-configs.ts";
import { keepDisplayAwake } from "./helpers/open-live-set/keep-display-awake.ts";
import { type DeciderSettings } from "./helpers/judge/decider-first-judge.ts";
import { type JudgeOverride } from "./helpers/judge/judge-section.ts";
import { resolveDeciderSettings } from "./helpers/judge/decider-settings.ts";
import { generateRunId } from "./helpers/json-results/run-id.ts";
import { type RunRecord } from "./helpers/trials/resume/run-record.ts";
import { setQuietMode } from "./helpers/quiet-mode.ts";
import { type RunContext } from "./helpers/trials/run-trials.ts";
import { runAllScenarios } from "./helpers/trials/run-all-scenarios.ts";
import { printRunHeader } from "./helpers/reporting/run-header.ts";
import { printSummary } from "./helpers/reporting/summary-printer.ts";
import { parseRepeatCount } from "./helpers/trials/multi-trial-runs.ts";
import { resumeOptions } from "./helpers/trials/resume/resume-options.ts";
import { startRunFolder } from "./helpers/trials/resume/run-folder.ts";
import {
  loadScenarios,
  printList,
  printTags,
} from "./load-scenarios/load-scenarios.ts";
import { parseTagArgs } from "./load-scenarios/scenario-tags.ts";
import { buildRunEnv, envLabel, type RunEnv } from "./run-env/run-env.ts";
import { errorMessage } from "#src/shared/error-message.ts";
import { installMismatch } from "../../scripts/live-api/install-check/install-check.ts";

collapseStdoutNewlines();

export type { ModelSpec, JudgeOverride };

interface CliOptions {
  test: string[];
  /** Tag filter (repeatable; each value may be a comma list). */
  tag: string[];
  model: string[];
  /** Enable small-model mode (basic skills tier + reduced param schemas). */
  smallModel?: boolean;
  /** Use JSON tool-result output (default: compact, the product default). */
  json?: boolean;
  /** Comma-separated tool subset (short or full names; default: all standard). */
  tools?: string;
  /** Enable the opt-in Direct Live API tool on top of the toolset. */
  liveApi?: boolean;
  /** Thinking level(s): `<level>` or `<provider/model>=<level>`, repeatable and
   *  comma-separated. */
  thinking: string[];
  judge?: string;
  /** Thinking level for the LLM judge. */
  judgeThinking?: string;
  /** Judge with this decider first; the LLM judge handles what it won't decide. */
  decider?: string;
  repeat?: string;
  /** Run id of an earlier run to finish, replaying its saved options. */
  resume?: string;
  list?: boolean;
  listTags?: boolean;
  listModels?: string | boolean;
  all?: boolean;
  /** Run the ordering canary subset from evals/canary-scenarios.txt. */
  canary?: boolean;
  skipSetup?: boolean;
  skipJudge?: boolean;
  skipReflection?: boolean;
  /** Whether to seed the opening connect turn (--no-seed-connect sets false). */
  seedConnect?: boolean;
  quiet?: boolean;
  usage?: boolean;
  /** Max output tokens per model call (default depends on the provider). */
  outputTokens?: number;
  /** Whether to write JSON result files to disk (--no-save sets false). */
  save?: boolean;
  /** Save passing trials' conversations too, not just failed ones. */
  savePassing?: boolean;
  baseUrl?: string;
  /** Context size in tokens for `local/...` models (Ollama or LM Studio). */
  context?: number;
}

/**
 * Collector function for multiple flag values
 *
 * @param value - Current flag value
 * @param previous - Previously collected values
 * @returns Updated array of values
 */
function collectValues(value: string, previous: string[]): string[] {
  return [...previous, value];
}

/**
 * Read the ordering canary's scenario ids.
 *
 * The list is a checked-in file rather than a tag so that adding a scenario to
 * the gate stays a reviewable act. Blank lines and #-comments are ignored.
 *
 * @returns Scenario ids to run
 */
function readCanaryScenarios(): string[] {
  const path = fileURLToPath(
    new URL("../canary-scenarios.txt", import.meta.url),
  );

  return readFileSync(path, "utf8")
    .split("\n")
    .map((line) => line.replace(/#.*$/, "").trim())
    .filter((line) => line !== "");
}

const program = new Command();

program
  .name("eval")
  .description("Run Producer Pal evaluation scenarios against Ableton Live")
  .showHelpAfterError(true)
  .option(
    "-t, --test <id>",
    "Run specific scenario(s) by ID",
    collectValues,
    [],
  )
  .option(
    "--tag <name>",
    "Run scenarios carrying any of these tags (repeatable, comma-separated)",
    collectValues,
    [],
  )
  .option(
    "-m, --model <provider/model>",
    "Model(s) to test (e.g., gemini-4-neon, local/qwen3.8)",
    collectValues,
    [],
  )
  .option(
    "--small-model",
    "Enable small-model mode (basic skills + reduced param schemas)",
  )
  .option(
    "--json",
    "Use JSON tool-result output (default: compact, the product default)",
  )
  .option(
    "--tools <list>",
    "Comma-separated tool subset, short or full names (default: all standard tools)",
  )
  .option(
    "--live-api",
    "Enable the Direct Live API tool (ppal-live-api) on top of the toolset",
  )
  .option(
    "--thinking <spec>",
    "Thinking level (off, low, medium, high, ultra) for every -m model, or <provider/model>=<level> for one (repeatable, comma-separated)",
    collectValues,
    [],
  )
  .option(
    "-o, --output-tokens <number>",
    "Max output tokens per model call, reasoning included (AI SDK providers; default the model's own, 8192 on OpenRouter and Vercel, 131072 for local)",
    parseOutputTokens,
  )
  .option(
    "-j, --judge <provider/model>",
    `Override judge LLM (default: ${DEFAULT_JUDGE_MODEL})`,
  )
  .option(
    "--judge-thinking <level>",
    "Thinking level (off, low, medium, high, ultra) for the -j judge",
  )
  .option(
    "--decider <provider/model>",
    "Judge with a decider first; the -j LLM judge decides what it escalates. jev (hosted Jev, first provider with a key), typesafe|openrouter|vercel (Jev there), openai (its Decisions API), or <provider>/<model>, e.g. ollama/autotrust-jev",
  )
  .option(
    "-r, --repeat <N>",
    "Run each scenario N times to detect flaky results (all scenarios once per round)",
  )
  .option(
    "--resume <runId>",
    "Finish an earlier run with its own options, skipping trials already done (takes only -r, -q, -u)",
  )
  .option("-l, --list", "List available scenarios")
  .option("--list-tags", "List scenario tags with their counts, then exit")
  .option(
    "--list-models [provider]",
    "List models for a provider (omit to list providers), then exit",
  )
  .option(
    "-s, --skip-setup",
    "Skip Live Set setup (use existing MCP connection)",
  )
  .option(
    "--skip-judge",
    "Skip the LLM-as-judge step (rely on deterministic checks only)",
  )
  .option(
    "--skip-reflection",
    "Skip the self-reflection turn injected after a deterministic failure",
  )
  .option(
    "--no-seed-connect",
    "Let the model run the opening connect turn instead of seeding it",
  )
  .option("-q, --quiet", "Suppress detailed AI and judge responses")
  .option("-u, --usage", "Show per-step token usage")
  .option("--no-save", "Skip writing JSON result files to disk")
  .option(
    "--save-passing",
    "Also save passing trials' conversations, for scripts/chat --resume",
  )
  .option("-a, --all", "Run all scenarios")
  .option(
    "--canary",
    "Run the ordering canary subset (evals/canary-scenarios.txt)",
  )
  .option(
    "-b, --base-url <url>",
    "Base URL for local provider (default: http://localhost:11434/v1)",
  )
  .option(
    "--context <tokens>",
    "Context size for local/... models (Ollama or LM Studio): Ollama runs <model>-ctx<tokens> copies with that num_ctx; LM Studio reloads a model at that size if it is loaded at another",
    parseContextTokens,
  )
  .action(async (given: CliOptions) => {
    const { argv, options } = await resolveResumeOrExit(given);

    // Apply --base-url to env so the local provider picks it up
    if (options.baseUrl) {
      process.env.LOCAL_BASE_URL = options.baseUrl;
    }

    if (options.listModels != null) {
      process.exit(
        await listModels(options.listModels, { baseUrl: options.baseUrl }),
      );
    }

    if (options.listTags) {
      printTags();

      return;
    }

    if (options.list) {
      printList(buildRunEnv(options));

      return;
    }

    await runEvaluation(options, argv);
  });

program.parse();

/**
 * Settle the options to run with, reporting a refused resume as a usage error.
 *
 * @param given - Options from the command line
 * @returns The command-line arguments to record and the options to run with
 */
async function resolveResumeOrExit(
  given: CliOptions,
): Promise<RunRecord<CliOptions>> {
  try {
    return await resumeOptions(program, given);
  } catch (error) {
    return program.error(errorMessage(error));
  }
}

/**
 * Run the evaluation with given options
 *
 * @param options - CLI options
 * @param argv - Command-line arguments the run was started with
 */
async function runEvaluation(
  options: CliOptions,
  argv: string[],
): Promise<void> {
  setQuietMode(options.quiet ?? false);

  // Before --canary expands into ids, so a resume replays the flag itself.
  const recorded: CliOptions = { ...options, resume: undefined };

  if (options.model.length === 0) {
    program.error(
      `-m, --model is required when running tests. ${LIST_MODELS_HINT}`,
    );
  }

  const tags = resolveSelection(options);

  const parsedSpecs = options.model.map((model) =>
    parseModelArgOrExit(program, model),
  );
  const parsedThinking = parseThinkingOrExit(options.thinking, parsedSpecs);
  const judgeOverride = parseJudgeOrExit(options);

  let decider: DeciderSettings | undefined;

  try {
    decider = resolveDeciderSettings(options);
  } catch (error) {
    program.error(errorMessage(error));

    return;
  }

  let runEnv: RunEnv;

  try {
    runEnv = buildRunEnv(options);
  } catch (error) {
    program.error(errorMessage(error));

    return;
  }

  const mismatch = await installMismatch("EVAL_INSTALL_CHECK");

  if (mismatch != null) {
    program.error(mismatch);

    return;
  }

  const label = envLabel(runEnv);

  try {
    const scenarios = loadScenarios({
      testIds: options.all ? undefined : options.test,
      tags,
    });

    if (scenarios.length === 0) {
      console.error("No scenarios to run.");
      process.exit(1);
    }

    const repeatCount = parseRepeatCount(options.repeat);

    // After every other option is checked: this creates models on the server.
    const modelSpecs =
      options.context == null
        ? parsedSpecs
        : await applyContextOrExit(program, parsedSpecs, options.context);
    const thinking = renameThinkingModels(
      parsedThinking,
      parsedSpecs,
      modelSpecs,
    );

    printRunHeader({
      scenarioCount: scenarios.length,
      modelSpecs,
      repeatCount,
      label,
      context: options.context,
      thinking,
      judgeOverride,
      decider,
      deciderIgnored: options.decider != null && options.skipJudge === true,
    });

    keepDisplayAwake();

    const runId = options.resume ?? generateRunId();
    const resumed = await startRunFolder(runId, options, argv, recorded);
    const runCtx: RunContext = {
      runId,
      judgeOverride,
      decider,
      repeatCount,
      thinking,
      options,
      resumed,
    };

    const resultsByScenario = await runAllScenarios(
      scenarios,
      modelSpecs,
      runEnv,
      label,
      runCtx,
    );

    printSummary(resultsByScenario, modelSpecs, label);
  } catch (error) {
    console.error("Error:", errorMessage(error));
    process.exit(1);
  }
}

/**
 * Parse `--thinking`, reporting a bad spec as a CLI usage error.
 *
 * @param values - Collected `--thinking` values
 * @param modelSpecs - The run's models
 * @returns Level per model key
 */
function parseThinkingOrExit(
  values: string[],
  modelSpecs: ModelSpec[],
): ThinkingByModel {
  try {
    return parseThinkingArgs(values, modelSpecs);
  } catch (error) {
    return program.error(errorMessage(error));
  }
}

/**
 * Parse `-j` and `--judge-thinking`, reporting a bad one as a CLI usage error.
 *
 * @param options - CLI options
 * @returns The judge model and its thinking level
 */
function parseJudgeOrExit(options: CliOptions): JudgeOverride {
  const spec = parseModelArgOrExit(
    program,
    options.judge ?? DEFAULT_JUDGE_MODEL,
  );

  try {
    return {
      ...spec,
      thinking: parseJudgeThinking(options.judgeThinking, spec),
    };
  } catch (error) {
    return program.error(errorMessage(error));
  }
}

/**
 * Settle which scenarios the run asked for. `--canary` expands to its id list;
 * `-t` and `--tag` narrow (both given, a scenario has to match both); `-a` takes
 * everything and refuses to be narrowed.
 *
 * @param options - CLI options, mutated in place when --canary supplies the ids
 * @returns The requested tags (empty when none)
 */
function resolveSelection(options: CliOptions): string[] {
  const narrowed = options.test.length > 0 || options.tag.length > 0;

  if (options.canary) {
    if (options.all || narrowed) {
      program.error("--canary cannot be combined with --all, --test or --tag");
    }

    options.test = readCanaryScenarios();
    console.log(`Canary: ${options.test.length} scenarios`);

    return [];
  }

  if (options.all && narrowed) {
    program.error("--all cannot be combined with --test or --tag");
  }

  if (!options.all && !narrowed) {
    program.error(
      "must specify -t, --test <id>, --tag <name>, -a, --all, or --canary",
    );
  }

  try {
    return parseTagArgs(options.tag);
  } catch (error) {
    program.error(errorMessage(error));

    return [];
  }
}
