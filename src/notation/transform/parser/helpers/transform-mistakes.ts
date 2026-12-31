// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import {
  gluedAccidentalHint,
  gluedCheckLine,
  isUnclosed,
  type SyntaxFailure,
  unclosedCommentHint,
  zeroDenominatorHint,
} from "#src/notation/peggy-error-formatter.ts";
import {
  parse,
  type ParseOptions,
  type TimeRange,
  type TransformStatement,
} from "../transform-parser.ts";
import { type FailedLine, readFailedLine } from "./failed-line.ts";
import { isTransformSharp } from "./transform-comments.ts";
import {
  afterParameterMistake,
  barBeatValueMistake,
  shorthandMathMistake,
  unknownParameterMistake,
} from "./transform-assignment-mistakes.ts";
import { misplacedKeywordMistake } from "./transform-argument-mistakes.ts";
import {
  bareConditionMistake,
  unknownPropertyMistake,
  whereNameMistake,
} from "./transform-condition-mistakes.ts";

// Runs only after a parse has already failed, so a hint can never change what
// parses. Each check returns a short fix, or null when it isn't sure — the
// generic error is better than a wrong fix. Regexes here must stay linear:
// transforms have no length cap and this runs on the Max thread.
type MistakeCheck = (line: FailedLine) => string | null;

/** Longest time range a hint repeats back, in characters. */
const MAX_ECHOED_RANGE = 60;

const CHECKS: MistakeCheck[] = [
  unclosedParen,
  ({ code }) => zeroDenominatorHint(code),
  zeroBarMistake,
  mixedWildcardRange,
  unknownPropertyMistake,
  whereNameMistake,
  bareConditionMistake,
  barBeatValueMistake,
  shorthandMathMistake,
  afterParameterMistake,
  danglingOperator,
  misplacedKeywordMistake,
  angleConstantMistake,
  unknownParameterMistake,
];

/**
 * Name the likely mistake on a transform line that failed to parse.
 * @param failure - Where the parse stopped
 * @param options - The options the failed parse ran with
 * @returns A short hint naming the fix, or null when no check is sure
 */
export function diagnoseTransformMistake(
  failure: SyntaxFailure,
  options?: ParseOptions,
): string | null {
  const comment = unclosedCommentHint(failure, isTransformSharp);

  if (comment != null) {
    return comment;
  }

  // Comment-free, so a pitch written in a comment can't take over the hint.
  const code = gluedCheckLine(failure, isTransformSharp);
  const glued = gluedAccidentalHint(code.line, code.column, false);

  if (glued != null) {
    return glued;
  }

  const failed = readFailedLine(failure, options);

  for (const check of CHECKS) {
    const hint = check(failed);

    if (hint != null) {
      return hint;
    }
  }

  return null;
}

/**
 * @param line - The failing line
 * @returns Hint for more `(` than `)`
 */
function unclosedParen(line: FailedLine): string | null {
  return isUnclosed(line.code, "(", ")")
    ? `unclosed "(" — add the missing ")".`
    : null;
}

/**
 * @param line - The failing line
 * @returns Hint for `0bar`, which no transform value accepts
 */
function zeroBarMistake(line: FailedLine): string | null {
  const token = /(?<![\w.|])0bars?(?!\w)/.exec(line.code)?.[0];

  return token == null
    ? null
    : `${token} isn't a duration: bar counts start at 1 (e.g. 1bar).`;
}

/**
 * @param line - The failing line
 * @returns Hint for a range whose whole-bar bound leaves its end unclear:
 *   `3|*-4|1` (would catch a note on 4|1) or `3|2-<4|*` (before bar 4, or
 *   through it?)
 */
function mixedWildcardRange(line: FailedLine): string | null {
  const { code, options } = line;

  const match =
    /(?<!\d)(\d+\|\*)-(\d+)\|(?!\*)([\d.+\-n/]*)/.exec(code) ??
    /(?<!\d)(\d+\|(?:\*|[\d.]+(?:[+-]n[\d./]+)?))-<(\d+)\|\*/.exec(code);

  // Too long to be a real range, and the hint would echo all of it.
  if (match == null || match[0].length > MAX_ECHOED_RANGE) {
    return null;
  }

  const [range, start, bar, beat = "1"] = match;
  const fixes = [
    { fix: `${start}-<${bar}|${beat}`, effect: `stop before ${bar}|${beat}` },
    { fix: `${start}-${bar}|*`, effect: `include all of bar ${bar}` },
  ]
    .filter(({ fix }) => selectsTime(fix, options))
    .map(({ fix, effect }) => `"${fix}" to ${effect}`);

  return fixes.length === 0
    ? null
    : `it's unclear where ${range} ends — write ${fixes.join(" or ")}.`;
}

/**
 * @param range - A half-open time range
 * @param options - The options to parse it with
 * @returns Whether it parses and covers any time
 */
function selectsTime(range: string, options?: ParseOptions): boolean {
  try {
    const [line] = parse(`${range}: v1`, options) as [TransformStatement];
    const { startBar, startBeat, endBar, endBeat } =
      line.timeRange as TimeRange;
    const beatsPerBar = options?.beatsPerBar ?? 4;

    return (endBar - startBar) * beatsPerBar + endBeat - startBeat > 0;
  } catch {
    return false;
  }
}

/**
 * @param line - The failing line
 * @returns Hint for a line ending in a math operator, as in `velocity = 100 +`
 */
function danglingOperator(line: FailedLine): string | null {
  const { code, rest } = line;

  // The parse stops at the operator (`velocity = *`, where no value can start
  // with it) or just after it (`velocity = 1 +`, `velocity = -`).
  if (/^[+\-*/%]$/.test(rest)) {
    return `nothing after "${rest}" — add a value or remove it.`;
  }

  const head = code.trimEnd();
  const op = head.slice(-1);

  // `n/` is a half-written note value, not a division.
  return rest === "" &&
    head.includes("=") &&
    "+-*/%".includes(op) &&
    op !== "" &&
    !/(?<![\w.])n[\d.]*.$/.test(head)
    ? `nothing after "${op}" — add a value or remove it.`
    : null;
}

/**
 * @param line - The failing line
 * @returns Hint for a radians constant (`pi`, `tau`, `Math.PI`), which
 *   waveform arguments don't use
 */
function angleConstantMistake(line: FailedLine): string | null {
  const name = /^(?:Math\.)?(?:pi|tau)(?![\w.])/i.exec(line.rest)?.[0];

  return name == null
    ? null
    : `there is no ${name}: sin(), cos(), saw(), tri() and square() take a cycle length, not an angle — e.g. sin(1bar) or sin(n/4).`;
}
