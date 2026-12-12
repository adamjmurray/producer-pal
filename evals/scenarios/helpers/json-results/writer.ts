// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Writes JSON eval results to disk
 */

import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { externalizeInjectedBlocks } from "./injected-blocks.ts";
import { type JsonEvalResult, RESULTS_DIR } from "./types.ts";

/**
 * Write a JSON eval result to disk.
 * Creates the directory structure if needed.
 *
 * @param result - The JSON eval result to persist
 * @returns Path to the written file
 */
export async function writeJsonResult(result: JsonEvalResult): Promise<string> {
  const dir = join(RESULTS_DIR, result.runId);

  await mkdir(dir, { recursive: true });

  const stored = await externalizeInjectedBlocks(result, dir);
  const filePath = resultFilePath(result);

  await writeFile(filePath, JSON.stringify(stored, null, 2) + "\n");

  return filePath;
}

/**
 * Where a trial's saved conversation goes: a `conversations/` folder beside
 * the results, since every `.json` in the run folder is read as a result.
 *
 * @param result - The trial's JSON result
 * @returns Absolute path to the conversation file
 */
export function conversationFilePath(result: JsonEvalResult): string {
  return join(
    RESULTS_DIR,
    result.runId,
    "conversations",
    buildResultFilename(result),
  );
}

/**
 * Where a result is saved.
 *
 * @param result - The eval result
 * @returns Path to its file
 */
export function resultFilePath(result: JsonEvalResult): string {
  return join(RESULTS_DIR, result.runId, buildResultFilename(result));
}

/**
 * Build a descriptive filename encoding scenario, model, config, and trial.
 * Format: {scenarioId}--{model}--{configProfileId}[--trial-{N}].json
 *
 * @param result - The eval result
 * @returns Filename string
 */
function buildResultFilename(result: JsonEvalResult): string {
  const model = result.model.replaceAll("/", "_");
  const trialSuffix =
    result.totalTrials != null && result.totalTrials > 1
      ? `--trial-${result.trial}`
      : "";

  return `${result.scenarioId}--${model}--${result.configProfileId}${trialSuffix}.json`;
}
