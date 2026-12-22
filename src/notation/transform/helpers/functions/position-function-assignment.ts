// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import {
  type ExpressionNode,
  type TransformAssignment,
} from "../../parser/transform-parser.ts";

// Functions that return the note's new start, not an amount to add to it.
const POSITION_FUNCTIONS = new Set(["swing", "quant"]);

/**
 * Throw when a compound assignment (`+=`, `-=`, `*=`, `/=`) takes a `swing()`
 * or `quant()` call directly, negated or not. They return a position, so
 * `timing += swing(...)` adds the note's own start to its swung start and slides
 * the note later (out of the clip). A call inside arithmetic isn't checked.
 * @param assignment - A parsed assignment
 * @throws Error naming the function and the fix
 */
export function checkPositionFunctionAssignment(
  assignment: TransformAssignment,
): void {
  const { compound, parameter } = assignment;
  const value = compound == null ? undefined : assignedValue(assignment);

  if (
    typeof value === "object" &&
    value.type === "function" &&
    POSITION_FUNCTIONS.has(value.name)
  ) {
    throw new Error(
      `${value.name}() returns the new start, so use "${parameter} = ${value.name}(...)", not "${parameter} ${compound}"`,
    );
  }
}

/**
 * The value written after the operator, without any leading minus. Use it for a
 * check on what kind of value was assigned: the parser wraps the value for every
 * compound operator but `+=`, and for a minus, so the expression's own type
 * doesn't show it.
 * @param assignment - A parsed assignment
 * @returns The value as written, minus signs removed
 */
export function assignedValue(assignment: TransformAssignment): ExpressionNode {
  const { compound, expression } = assignment;
  let value = expression;

  // `*=` / `/=` parse as `= current * x`.
  if (
    (compound === "*=" || compound === "/=") &&
    typeof value === "object" &&
    "right" in value
  ) {
    value = value.right;
  }

  // Both `-= x` and `-x` parse as `0 - x`.
  while (
    typeof value === "object" &&
    value.type === "subtract" &&
    value.left === 0
  ) {
    value = value.right;
  }

  return value;
}
