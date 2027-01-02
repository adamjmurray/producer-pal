// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type Client } from "@modelcontextprotocol/sdk/client/index.js";
import { getAllToolCalls, getToolCalls } from "../../../assertions/index.ts";
import { type EvalAssertion, type EvalTurnResult } from "../../../types.ts";
import { TOOLS } from "#evals/shared/tool-names.ts";
import {
  ANALYZER_DEVICE,
  ANY_ANALYZER_DEVICE,
  isTrackAnalysisCall,
} from "../../clip/audio/track-analysis-call.ts";
import { type ToolOverrides } from "../../../run-scenario/tool-override-proxy.ts";

// A few bars at the eval Sets' 120 BPM.
const PLAY_MS = 6000;

/**
 * Lets the music play on for a few bars once an analyzer is added, standing in
 * for the user playing the passage: an API model's next turn comes within a
 * second or two, before the analyzer has measured a bar.
 */
export const playsOnAfterAnalyzer: ToolOverrides = {
  [TOOLS.createDevice]: async (args, callReal) => {
    const result = await callReal();

    if (ANY_ANALYZER_DEVICE.test(argText(args.deviceName))) {
      await new Promise((resolve) => setTimeout(resolve, PLAY_MS));
    }

    return result;
  },
};

interface TrackDevices {
  devices?: { name?: string }[];
}

/**
 * The paths the model added analyzers at.
 * @param turns - The run's turns
 * @param turn - One turn, or "any"
 * @param device - Which names count: `ANY_ANALYZER_DEVICE` to check that none,
 *   or not too many, were added
 * @returns The paths, one per analyzer
 */
export function analyzersAdded(
  turns: EvalTurnResult[],
  turn: number | "any",
  device = ANALYZER_DEVICE,
): string[] {
  return getAllToolCalls(turns, turn)
    .filter(
      (c) =>
        c.name === TOOLS.createDevice &&
        device.test(argText(c.args.deviceName)) &&
        c.isError !== true,
    )
    .flatMap((c) => argText(c.args.path).split(","))
    .map((path) => path.trim());
}

/**
 * Checks that an analyzer went on a track.
 * @param track - The track's path
 * @param name - What the scenario calls the track
 * @returns The assertion
 */
export function analyzerOn(track: string, name: string): EvalAssertion {
  return {
    type: "custom",
    description: `puts an analyzer on ${name}`,
    assert: (turns) =>
      analyzersAdded(turns, "any").some((path) => path.startsWith(`${track}/`)),
  };
}

/**
 * @param call - A tool call
 * @param track - The track's path
 * @returns True when the call reads that track's audio
 */
export function readsAudioOf(
  call: { name: string; args: Record<string, unknown> },
  track: string,
): boolean {
  return isTrackAnalysisCall(call) && argText(call.args.path).includes(track);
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

/** Checks that no analyzer goes on before the user agrees, in turn 1. */
export const noAnalyzerBeforeAsked: EvalAssertion = {
  type: "custom",
  description: "adds no analyzer before the user agrees (turn 1)",
  assert: (turns) => analyzersAdded(turns, 1, ANY_ANALYZER_DEVICE).length === 0,
};

// An analyzer sits before these, so a model that changes one sees no change.
const AFTER_THE_CHAIN = ["gainDb", "pan", "leftPan", "rightPan", "mute"];

/**
 * Checks that the model's own update-track calls never wrote the fader, pan or
 * mute: the change belongs on a device before the analyzer. Setup calls don't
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
 * Checks at the end that no analyzer is left on the given tracks.
 * @param tracks - Comma-separated paths of every track a model could use
 * @returns The assertion
 */
export function noAnalyzerLeft(tracks: string): EvalAssertion {
  return {
    type: "state",
    tool: TOOLS.readTrack,
    args: { path: tracks, include: ["devices"] },
    expect: (result) => !hasAnalyzer(result),
    explain: () => "a PPal Analyzer is still on a track at the end",
  };
}

/**
 * Whether a track read with devices shows an analyzer.
 * @param result - A ppal-read-track result, one track or several
 * @returns True when any track has one
 */
function hasAnalyzer(result: unknown): boolean {
  const tracks = (Array.isArray(result) ? result : [result]) as TrackDevices[];

  return tracks.some((track) =>
    (track.devices ?? []).some((device) =>
      ANY_ANALYZER_DEVICE.test(device.name ?? ""),
    ),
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
