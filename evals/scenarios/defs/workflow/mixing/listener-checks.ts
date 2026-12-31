// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type Client } from "@modelcontextprotocol/sdk/client/index.js";
import { getAllToolCalls, getToolCalls } from "../../../assertions/index.ts";
import { type EvalAssertion, type EvalTurnResult } from "../../../types.ts";
import { TOOLS } from "#evals/shared/tool-names.ts";
import { type ToolOverrides } from "../../../run-scenario/tool-override-proxy.ts";

const LISTENER = /listener/i;

// A few bars at the eval Sets' 120 BPM.
const PLAY_MS = 6000;

/**
 * Lets the music play on for a few bars once a listener is added, standing in
 * for the user playing the passage: an API model's next turn comes within a
 * second or two, before the listener has measured a bar.
 */
export const playsOnAfterListener: ToolOverrides = {
  [TOOLS.createDevice]: async (args, callReal) => {
    const result = await callReal();

    if (LISTENER.test(argText(args.deviceName))) {
      await new Promise((resolve) => setTimeout(resolve, PLAY_MS));
    }

    return result;
  },
};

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

/**
 * Checks that a listener went on a track.
 * @param track - The track's path
 * @param name - What the scenario calls the track
 * @returns The assertion
 */
export function listenerOn(track: string, name: string): EvalAssertion {
  return {
    type: "custom",
    description: `puts a listener on ${name}`,
    assert: (turns) =>
      listenersAdded(turns, "any").some((path) => path.startsWith(`${track}/`)),
  };
}

/**
 * @param call - A tool call
 * @param call.name - The tool
 * @param call.args - Its args
 * @param track - The track's path
 * @returns True when the call reads that track's audio
 */
export function readsAudioOf(
  { name, args }: { name: string; args: Record<string, unknown> },
  track: string,
): boolean {
  return (
    name === TOOLS.readTrack &&
    argText(args.path).includes(track) &&
    JSON.stringify(args.include ?? []).includes("audio")
  );
}

/** The tools that can change how a track sounds. */
export const CHANGE_TOOLS = new Set<string>([
  TOOLS.updateTrack,
  TOOLS.updateDevice,
  TOOLS.updateClip,
  TOOLS.createDevice,
]);

/**
 * Checks that the model changed something, and only on the given tracks.
 * @param tracks - The tracks' paths
 * @param description - What the report calls the check
 * @returns The assertion
 */
export function changesOnly(
  tracks: string[],
  description: string,
): EvalAssertion {
  // A track itself, or anything on it.
  const onTracks = new RegExp(`^(${tracks.join("|")})(?!\\d)`);

  return {
    type: "custom",
    description,
    assert: (turns) => {
      const paths = getToolCalls(turns, "any")
        .filter((c) => CHANGE_TOOLS.has(c.name))
        .flatMap((c) => argText(c.args.path).split(","))
        .map((path) => path.trim())
        .filter((path) => path !== "");

      return paths.length > 0 && paths.every((path) => onTracks.test(path));
    },
  };
}

/** Checks that the model changed no track, for a question that only asks. */
export const changesNothing: EvalAssertion = {
  type: "custom",
  description: "changes nothing",
  assert: (turns) =>
    !getToolCalls(turns, "any").some((c) => CHANGE_TOOLS.has(c.name)),
};

/** Checks that no listener goes on before the user agrees, in turn 1. */
export const noListenerBeforeAsked: EvalAssertion = {
  type: "custom",
  description: "adds no listener before the user agrees (turn 1)",
  assert: (turns) => listenersAdded(turns, 1).length === 0,
};

// A listener sits before these, so a model that changes one hears no change.
const AFTER_THE_CHAIN = ["gainDb", "pan", "leftPan", "rightPan", "mute"];

/**
 * Checks that the model's own update-track calls never wrote the fader, pan or
 * mute: the change belongs on a device before the listener. Setup calls don't
 * run through the model, so they aren't counted.
 */
export const leavesFaderAlone: EvalAssertion = {
  type: "custom",
  description: "leaves the fader, pan and mute alone",
  assert: (turns) =>
    !getToolCalls(turns, "any").some(
      (c) =>
        c.name === TOOLS.updateTrack &&
        AFTER_THE_CHAIN.some((param) => c.args[param] != null),
    ),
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
