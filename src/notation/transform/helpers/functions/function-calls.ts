// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { type FunctionNode } from "../../parser/transform-parser.ts";
import { type ArityNode } from "./function-arity.ts";

/**
 * Every function call in the tree, outermost first.
 * @param node - The expression or predicate to search
 * @yields Each function call, before the calls in its arguments
 */
export function* functionCalls(
  node: ArityNode | undefined,
): Generator<FunctionNode> {
  if (node == null || typeof node !== "object") {
    return;
  }

  if (node.type === "function") {
    yield node;

    for (const arg of node.args) {
      yield* functionCalls(arg);
    }
  } else if ("operand" in node) {
    yield* functionCalls(node.operand);
  } else if ("left" in node) {
    yield* functionCalls(node.left);
    yield* functionCalls(node.right);
  }
}
