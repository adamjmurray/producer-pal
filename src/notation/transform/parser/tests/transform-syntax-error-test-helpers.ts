// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { tryParseTransform } from "#src/notation/transform/transform-evaluator.ts";

/**
 * @param source - Transform string expected to fail
 * @param numerator - Time signature numerator
 * @param denominator - Time signature denominator
 * @returns The error message it fails with
 */
export function errorFor(
  source: string,
  numerator = 4,
  denominator = 4,
): string {
  try {
    tryParseTransform(source, denominator, numerator);
  } catch (error) {
    return (error as Error).message;
  }

  throw new Error(`expected "${source}" to fail`);
}
