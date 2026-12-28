// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import {
  OPT_IN_TOOL_DEFS,
  STANDARD_TOOL_DEFS,
} from "../../create-mcp-server.ts";

type CallCheck = (args: Record<string, unknown>) => boolean;

/**
 * Tools that aren't read-only, read off their defs, each with the check that
 * says whether a given call can change the Set.
 */
const WRITE_TOOLS: ReadonlyMap<string, CallCheck> = new Map(
  [...STANDARD_TOOL_DEFS, ...OPT_IN_TOOL_DEFS]
    .filter((def) => def.toolOptions.annotations?.readOnlyHint !== true)
    .map((def): [string, CallCheck] => [
      def.toolName,
      def.toolOptions.changesSet ?? (() => true),
    ]),
);

/** The tools with calls that wait their turn without changing the Set. */
const HOLDING_TOOLS: ReadonlyMap<string, CallCheck> = new Map(
  [...STANDARD_TOOL_DEFS, ...OPT_IN_TOOL_DEFS].flatMap(
    ({ toolName, toolOptions: { holdsQueue } }): Array<[string, CallCheck]> =>
      holdsQueue == null ? [] : [[toolName, holdsQueue]],
  ),
);

/**
 * Whether a tool call takes a turn in the write queue: a write, or a call that
 * later ones have to wait for.
 *
 * @param tool - Tool name
 * @param args - The call's arguments
 * @returns True for a call the queue runs in turn
 */
export function isQueuedCall(tool: string, args: object): boolean {
  return (
    isWriteCall(tool, args) ||
    (HOLDING_TOOLS.get(tool)?.(args as Record<string, unknown>) ?? false)
  );
}

/**
 * Whether a tool call can change the Live Set. Unknown tools can't: V8 refuses
 * them before touching anything.
 *
 * @param tool - Tool name
 * @param args - The call's arguments
 * @returns True for a call to a write tool that may change the Set
 */
export function isWriteCall(tool: string, args: object): boolean {
  return WRITE_TOOLS.get(tool)?.(args as Record<string, unknown>) ?? false;
}
