// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Decide whether a scenario should be skipped under the active run environment,
 * and build the synthetic `skipped` result for runs that are.
 *
 * A scenario declares `requires` (transforms DSL, bracket notation, memory,
 * specific tools, a small-model-excluded param, a large model, a model that
 * hears audio, a Live version, a plug-in). When the run can't satisfy one — e.g.
 * small-model mode doesn't teach the transforms DSL or hides a needed tool, the
 * `--tools` subset omits it, or `ABLETON_APP` is an older Live — the scenario
 * is reported as `skipped` instead of being run and failed, so scores stay
 * apples-to-apples.
 */

import {
  SMALL_MODEL_EXCLUDED_PARAMS,
  SMALL_MODEL_HIDDEN_TOOLS,
} from "#src/mcp-server/create-mcp-server.ts";
import { hearsAudio } from "#evals/scenarios/run-env/hears-audio.ts";
import { type ModelSpec } from "#evals/shared/parse-model-arg.ts";
import { hasVst3 } from "#evals/scenarios/run-env/has-vst3.ts";
import { toFullToolName } from "../../run-env/run-env.ts";
import { type EvalScenario } from "../../types.ts";
import { type JsonEvalResult } from "./types.ts";

/** The slice of the run environment that gates scenario requirements. */
interface SkipEnv {
  smallModelMode: boolean;
  /** Full tool names available this run (the resolved `--tools` subset). */
  tools: string[];
  /** Major version of the Live `ABLETON_APP` names, or null if unreadable. */
  liveMajorVersion: number | null;
}

/**
 * Decide whether a scenario should be skipped under the given run environment.
 *
 * @param scenario - The scenario to check
 * @param env - The active run environment (small-model mode, tool subset, Live version)
 * @param model - The model to run; absent when no model is chosen yet
 *   (`--list`), which leaves what depends on the model undecided
 * @returns A human-readable skip reason, or null if the scenario should run
 */
export function shouldSkipScenario(
  scenario: EvalScenario,
  env: SkipEnv,
  model?: ModelSpec,
): string | null {
  const req = scenario.requires;

  if (!req) {
    return null;
  }

  const smallModel = env.smallModelMode;

  if (req.transforms && smallModel) {
    return "requires the transforms DSL (not taught in small-model/basic skills)";
  }

  if (req.brackets && smallModel) {
    return "requires [...] stream notation (not taught in small-model/basic skills)";
  }

  if (req.memory && smallModel) {
    return "requires memory (not in small-model mode)";
  }

  if (req.largeModel && smallModel) {
    return "requires a large/frontier model (small-model mode active)";
  }

  if (req.params && smallModel) {
    const excluded = req.params.filter((p) =>
      SMALL_MODEL_EXCLUDED_PARAMS.has(p),
    );

    if (excluded.length > 0) {
      return `requires param(s) excluded in small-model mode: ${excluded.join(", ")}`;
    }
  }

  if (req.tools) {
    const required = req.tools.map(toFullToolName);

    // Small-model mode hides some whole tools (e.g. ppal-manage).
    const hidden = smallModel
      ? required.filter((tool) => SMALL_MODEL_HIDDEN_TOOLS.has(tool))
      : [];

    if (hidden.length > 0) {
      return `requires tool(s) hidden in small-model mode: ${hidden.join(", ")}`;
    }

    // Checked against the run's `--tools` subset. Bites only when the operator
    // restricts `--tools` below the required set.
    const missing = required.filter((tool) => !env.tools.includes(tool));

    if (missing.length > 0) {
      return `run's --tools subset excludes required tool(s): ${missing.join(", ")}`;
    }
  }

  return (
    hearsAudioSkipReason(req.hearsAudio, smallModel, model) ??
    vst3SkipReason(req.vst3) ??
    liveVersionSkipReason(req.liveVersion, env.liveMajorVersion)
  );
}

/**
 * Skip reason for a scenario whose model has to hear a tool's audio.
 *
 * @param required - Whether the scenario needs it
 * @param smallModel - Whether small-model mode is on
 * @param model - The model to run, if one is chosen
 * @returns A skip reason, or null if the model hears audio, isn't chosen yet, or
 *   doesn't have to
 */
function hearsAudioSkipReason(
  required: boolean | undefined,
  smallModel: boolean,
  model: ModelSpec | undefined,
): string | null {
  if (!required) {
    return null;
  }

  if (smallModel) {
    return "requires sample audio (not offered in small-model mode)";
  }

  return model == null || hearsAudio(model)
    ? null
    : `requires a model that hears audio in tool results (${model.provider}/${model.model} isn't known to)`;
}

/**
 * Skip reason for a required plug-in that isn't installed.
 *
 * @param file - VST3 file the scenario needs, if any
 * @returns A skip reason, or null if it is installed or none is needed
 */
function vst3SkipReason(file: string | undefined): string | null {
  return file == null || hasVst3(file)
    ? null
    : `requires a plug-in that isn't installed: ${file}`;
}

/**
 * Skip reason for a Live version requirement the run's Live doesn't meet.
 *
 * @param required - Minimum Live major version the scenario needs, if any
 * @param actual - Major version of the Live `ABLETON_APP` names, or null if unreadable
 * @returns A skip reason, or null if the requirement is met or absent
 */
function liveVersionSkipReason(
  required: number | undefined,
  actual: number | null,
): string | null {
  if (required == null) {
    return null;
  }

  if (actual == null) {
    return `requires Live ${required} or newer (could not read the Live version from ABLETON_APP)`;
  }

  return actual < required
    ? `requires Live ${required} or newer (ABLETON_APP is Live ${actual})`
    : null;
}

/**
 * Build the synthetic JSON result for a scenario that was skipped before running.
 *
 * @param scenario - The skipped scenario
 * @param runId - Unique run identifier
 * @param model - Model key (e.g. "google/gemini-3.8-flash")
 * @param configProfileId - Run-environment label (see `envLabel`)
 * @param reason - Why the scenario was skipped
 * @returns A JsonEvalResult with `result: "skipped"`
 */
export function buildSkippedResult(
  scenario: EvalScenario,
  runId: string,
  model: string,
  configProfileId: string,
  reason: string,
): JsonEvalResult {
  return {
    version: 1,
    runId,
    timestamp: new Date().toISOString(),
    scenarioId: scenario.id,
    scenarioDescription: scenario.description,
    ...(scenario.kind && { kind: scenario.kind }),
    model,
    configProfileId,
    result: "skipped",
    skipReason: reason,
    turns: [],
    checks: { pass: false, results: [] },
    totalDurationMs: 0,
  };
}
