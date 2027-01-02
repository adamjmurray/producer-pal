// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Reading a ppal-read-track call's audio-analysis include and its params. Each
// still works under its old name (`audio`, `audioRange`, ...), so a model that
// sends one counts the same.

import { type ToolCall } from "#evals/chat/shared/types.ts";
import { TOOLS } from "#evals/shared/tool-names.ts";
import { argText } from "../../arg-text.ts";

// Not the `audio` inside `sample-audio`.
const ANALYSIS_INCLUDE = /(?<![\w-])audio(-analysis)?(?![\w-])/;

/**
 * The PPal Analyzer, in any spelling a model sends. For a check that the model
 * added one: the retired name fails it, so a prompt that leaks it shows.
 */
export const ANALYZER_DEVICE = /analyzer/i;

/**
 * The same, or its retired name, PPal Listener, whose file can still load. For
 * a check that none was added or is left.
 */
export const ANY_ANALYZER_DEVICE = /analyzer|listener/i;

type AnalysisParam =
  | "analysisRange"
  | "analysisCompare"
  | "analysisReference"
  | "analysisReferenceRange";

/**
 * Whether a call asks for a track's measurements.
 * @param call - A tool call
 * @param call.name - The tool
 * @param call.args - Its args
 * @returns True for a track read with the include, under either name
 */
export function isTrackAnalysisCall({
  name,
  args,
}: Pick<ToolCall, "name" | "args">): boolean {
  return (
    name === TOOLS.readTrack && ANALYSIS_INCLUDE.test(argText(args.include))
  );
}

/**
 * An analysis param's value, sent under its name or its old one.
 * @param args - A track read's args
 * @param param - The param's current name
 * @returns The value's text, or "" when neither was sent
 */
export function analysisArg(
  args: Record<string, unknown>,
  param: AnalysisParam,
): string {
  return argText(args[param] ?? args[param.replace("analysis", "audio")]);
}
