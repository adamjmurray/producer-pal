// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Reading the connect and upgrade scenarios' tool calls: which `ppal-connect`
 * calls were a version check or one part of a result, and which `ppal-manage`
 * action ran.
 */

import { TOOLS } from "#evals/shared/tool-names.ts";
import { type EvalTurnResult, type ToolCall } from "../../../../types.ts";

/**
 * @param call - A tool call
 * @returns True for `ppal-connect` with `versionCheck: true`
 */
export function isVersionCheck(call: ToolCall): boolean {
  return call.name === TOOLS.connect && call.args.versionCheck === true;
}

/**
 * @param call - A tool call
 * @returns True for a `ppal-connect` that is not a version check
 */
export function isFullConnect(call: ToolCall): boolean {
  return call.name === TOOLS.connect && call.args.versionCheck !== true;
}

/**
 * Which part of the connect result a call got. Codex and Vibe get the result in
 * parts, one call each.
 * @param call - A `ppal-connect` call
 * @returns The part and how many there are, or null when it wasn't in parts
 */
export function connectPart(
  call: ToolCall,
): { part: number; total: number } | null {
  const match = /^\(Connecting: part (\d+) of (\d+)\)/.exec(call.result ?? "");

  return match && { part: Number(match[1]), total: Number(match[2]) };
}

/**
 * @param action - The `ppal-manage` action
 * @returns A test for a call to that action
 */
export function isManage(action: string): (call: ToolCall) => boolean {
  return (call) => call.name === TOOLS.manage && call.args.action === action;
}

/**
 * @param turns - All turns
 * @param from - The first turn to read
 * @returns Every call from that turn on, in order, failed attempts included
 */
export function callsFrom(turns: EvalTurnResult[], from: number): ToolCall[] {
  return turns.slice(from).flatMap((turn) => turn.toolCalls);
}
