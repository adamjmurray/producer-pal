// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import {
  commentFreeLine,
  fixParses as fixParsesWith,
  type SyntaxFailure,
} from "#src/notation/peggy-error-formatter.ts";
import { parse, type ParseOptions } from "../transform-parser.ts";
import { isTransformSharp } from "./transform-comments.ts";

/** A transform line that failed to parse, split where the parse stopped. */
export interface FailedLine {
  /** The whole line, comments removed */
  code: string;
  /** The line up to where the parse failed, comments removed */
  before: string;
  /** The line from where the parse failed, comments removed and trimmed */
  rest: string;
  /** The meter the line was parsed in */
  options?: ParseOptions;
}

/**
 * Split a failing line at the failure, with comments removed.
 * @param failure - Where the parse stopped
 * @param options - The options the failed parse ran with
 * @returns The line's parts
 */
export function readFailedLine(
  failure: SyntaxFailure,
  options?: ParseOptions,
): FailedLine {
  const { line: code, column } = commentFreeLine(failure, isTransformSharp);

  return {
    code,
    before: code.slice(0, column),
    rest: code.slice(column).trim(),
    options,
  };
}

/**
 * @param fix - A transform statement
 * @returns Whether it parses
 */
export function fixParses(fix: string): boolean {
  return fixParsesWith(parse, fix);
}
