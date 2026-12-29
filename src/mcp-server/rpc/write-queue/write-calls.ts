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

/** The tools with calls that wait for playback to stop. */
const HOLDING_TOOLS = toolsWith("holdsQueue");

/** The tools with calls that don't wait behind one of those. */
const SKIPPING_TOOLS = toolsWith("skipsHold");

/** The tools with calls that start playback. */
const STARTING_TOOLS = toolsWith("startsPlayback");

/**
 * Whether a tool call takes a turn in the write queue: a write, or a call that
 * later ones have to wait for.
 *
 * @param tool - Tool name
 * @param args - The call's arguments
 * @returns True for a call the queue runs in turn
 */
export function isQueuedCall(tool: string, args: object): boolean {
  return isWriteCall(tool, args) || isPlaybackHold(tool, args);
}

/**
 * Whether a call only waits for playback to stop once V8 has it, so a call that
 * skips holds can run beside it.
 *
 * @param tool - Tool name
 * @param args - The call's arguments
 * @returns True for a playback hold
 */
export function isPlaybackHold(tool: string, args: object): boolean {
  return (
    !skipsPlaybackHold(tool, args) &&
    (HOLDING_TOOLS.get(tool)?.(args as Record<string, unknown>) ?? false)
  );
}

/**
 * Whether a call goes to V8 without waiting for a playback hold to end.
 *
 * @param tool - Tool name
 * @param args - The call's arguments
 * @returns True for a call that ends the hold
 */
export function skipsPlaybackHold(tool: string, args: object): boolean {
  return SKIPPING_TOOLS.get(tool)?.(args as Record<string, unknown>) ?? false;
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

/**
 * Whether a call starts playback, so a stop sent after it must not run first.
 *
 * @param tool - Tool name
 * @param args - The call's arguments
 * @returns True for a call that starts playback
 */
export function startsPlayback(tool: string, args: object): boolean {
  return STARTING_TOOLS.get(tool)?.(args as Record<string, unknown>) ?? false;
}

// --- Helpers below main exports ---

/**
 * @param option - A def option that checks a call's args
 * @returns The tools whose def has it, each with its check
 */
function toolsWith(
  option: "holdsQueue" | "skipsHold" | "startsPlayback",
): ReadonlyMap<string, CallCheck> {
  return new Map(
    [...STANDARD_TOOL_DEFS, ...OPT_IN_TOOL_DEFS].flatMap(
      ({ toolName, toolOptions }): Array<[string, CallCheck]> => {
        const check = toolOptions[option];

        return check == null ? [] : [[toolName, check]];
      },
    ),
  );
}
