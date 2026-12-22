// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { parse } from "#src/notation/transform/parser/transform-parser.ts";

/**
 * The lines of a transforms string that write duration, in either spelling:
 * `duration = n/16` or the shorthand `n/16` (also `1bar`, `1bar-n/16`).
 * Matching the word `duration` fails the shorthand, so this asks the parser.
 *
 * @param transforms - The transforms text, one statement per line
 * @returns The duration lines, trimmed, in order
 */
export function durationTransforms(transforms: string): string[] {
  return transforms
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && writesDuration(line));
}

/**
 * The value side of a duration line: after any selector and `duration =`.
 *
 * @param line - A line from {@link durationTransforms}
 * @returns The value, e.g. `n/4` for both `C1: duration = n/4` and `n/4`
 */
export function durationValue(line: string): string {
  return line
    .slice(line.indexOf(":") + 1)
    .replace(/^\s*duration\s*[-+*/]?=/i, "")
    .trim();
}

/**
 * @param line - One transform statement
 * @returns Whether it parses to a duration assignment
 */
function writesDuration(line: string): boolean {
  try {
    return parse(line).some(
      (statement) =>
        "parameter" in statement && statement.parameter === "duration",
    );
  } catch {
    return false;
  }
}
