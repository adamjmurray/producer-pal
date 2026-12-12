// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { type Client } from "@modelcontextprotocol/sdk/client/index.js";
import { getAllToolCalls } from "../../../assertions/index.ts";
import { type EvalAssertion, type EvalTurnResult } from "../../../types.ts";
import { TOOLS } from "#evals/shared/tool-names.ts";

const LISTENER = /listener/i;

interface TrackDevices {
  devices?: { name?: string }[];
}

/**
 * The paths the model added listeners at.
 * @param turns - The run's turns
 * @param turn - One turn, or "any"
 * @returns The paths, one per listener
 */
export function listenersAdded(
  turns: EvalTurnResult[],
  turn: number | "any",
): string[] {
  return getAllToolCalls(turns, turn)
    .filter(
      (c) =>
        c.name === TOOLS.createDevice &&
        LISTENER.test(argText(c.args.deviceName)) &&
        c.isError !== true,
    )
    .flatMap((c) => argText(c.args.path).split(","))
    .map((path) => path.trim());
}

/** Checks that no listener goes on before the user agrees, in turn 1. */
export const noListenerBeforeAsked: EvalAssertion = {
  type: "custom",
  description: "adds no listener before the user agrees (turn 1)",
  assert: (turns) => listenersAdded(turns, 1).length === 0,
};

/**
 * Stop Live after a run that left it playing.
 * @param client - The MCP client
 */
export async function stopPlayback(client: Client): Promise<void> {
  await setupCall(client, TOOLS.playback, { action: "stop" });
}

/**
 * Checks at the end that no listener is left on the given tracks.
 * @param tracks - Comma-separated paths of every track a model could use
 * @returns The assertion
 */
export function noListenerLeft(tracks: string): EvalAssertion {
  return {
    type: "state",
    tool: TOOLS.readTrack,
    args: { path: tracks, include: ["devices"] },
    expect: (result) => !hasListener(result),
    explain: () => "a PPal Listener is still on a track at the end",
  };
}

/**
 * Whether a track read with devices shows a listener.
 * @param result - A ppal-read-track result, one track or several
 * @returns True when any track has one
 */
function hasListener(result: unknown): boolean {
  const tracks = (Array.isArray(result) ? result : [result]) as TrackDevices[];

  return tracks.some((track) =>
    (track.devices ?? []).some((device) => LISTENER.test(device.name ?? "")),
  );
}

/**
 * Call a tool during setup, and stop the run if it fails.
 * @param client - The MCP client
 * @param name - Tool name
 * @param args - Tool args
 */
export async function setupCall(
  client: Client,
  name: string,
  args: Record<string, unknown>,
): Promise<void> {
  const result = await client.callTool({ name, arguments: args });

  if (result.isError === true) {
    throw new Error(`setup: ${name} failed: ${JSON.stringify(result.content)}`);
  }
}

/**
 * A tool arg as text; models send strings here.
 * @param value - The arg
 * @returns The text, or "" when it isn't a string
 */
export function argText(value: unknown): string {
  return typeof value === "string" ? value : "";
}
