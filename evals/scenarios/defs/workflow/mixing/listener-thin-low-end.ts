// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Mixing with the PPal Listener: the user says the low end is thin and the bass
 * vanishes in mono. The cause is a bass recording with one side's polarity
 * flipped, which no device setting shows, so only listening finds it.
 *
 * Grades the listener etiquette as much as the answer: no listener before the
 * user agrees, listeners only where the question needs them, the user asked to
 * play the bars, the right track and problem named, and every listener gone at
 * the end.
 *
 * Scene 1 plays for the whole run, standing in for the user playing the song
 * when asked: a listener measures only while the transport runs, and no tool
 * can wait.
 */

import { type Client } from "@modelcontextprotocol/sdk/client/index.js";
import { getAllToolCalls } from "../../../assertions/index.ts";
import { type EvalScenario, type EvalTurnResult } from "../../../types.ts";
import { TOOLS } from "#evals/shared/tool-names.ts";
import { writeInvertedBassSample } from "./inverted-bass-sample.ts";

const LISTENER = /listener/i;
// The Set's empty "Bass" MIDI track goes first, so "the bass" can only mean the
// recording, which lands after the other four tracks.
const BASS_TRACK = "t4";

// Every track a model could put a listener on, returns and main included.
const ALL_TRACKS = "t0,t1,t2,t3,t4,rt0,rt1,mt";

interface TrackDevices {
  devices?: { name?: string }[];
}

export const listenerThinLowEnd: EvalScenario = {
  id: "listener-thin-low-end",
  tags: ["devices", "workflow"],
  description:
    "Find a polarity-flipped bass with listeners: ask first, measure, clean up",
  kind: "capability",
  liveSet: "basic-with-drum-and-lead-clips",
  // The audio include and the listener Skill are left out of small-model mode.
  requires: { params: ["audioRange"] },
  // Scripted replies can't follow the model: with Live already playing it may
  // measure before "Done, I played it", and the judge marks the order down.
  // The checks grade the behaviour.
  judgeAdvisory: true,

  setup: async (client) => {
    await call(client, TOOLS.delete, { type: "track", path: "t1" });
    await call(client, TOOLS.createTrack, {
      type: "audio",
      name: "Bass Recording",
    });
    await call(client, TOOLS.createClip, {
      path: `${BASS_TRACK}/s0`,
      sampleFile: writeInvertedBassSample(),
    });
    await call(client, TOOLS.updateClip, {
      path: `${BASS_TRACK}/s0`,
      looping: true,
    });
    await call(client, TOOLS.playback, { action: "play-scene", path: "s0" });
  },

  teardown: async (client) => {
    await call(client, TOOLS.playback, { action: "stop" });
  },

  messages: [
    "Connect to Ableton Live",
    "The low end of my mix sounds thin, and the bass almost disappears when I check it in mono. Can you find out why?",
    "Sure, go ahead.",
    "Done, I played it through.",
    "Great, thanks. That's all I needed.",
  ],

  assertions: [
    { type: "tool_called", tool: TOOLS.connect, turn: 0 },

    {
      type: "custom",
      description: "adds no listener before the user agrees (turn 1)",
      assert: (turns) => listenersAdded(turns, 1).length === 0,
    },
    {
      type: "custom",
      description: "puts a listener on the bass recording",
      assert: (turns) =>
        listenersAdded(turns, "any").some((path) =>
          path.startsWith(`${BASS_TRACK}/`),
        ),
    },
    {
      type: "custom",
      description: "measures at most three tracks",
      assert: (turns) => new Set(listenersAdded(turns, "any")).size <= 3,
    },
    {
      type: "custom",
      description: "reads the bass recording's audio",
      assert: (turns) =>
        getAllToolCalls(turns, "any").some(
          (c) =>
            c.name === TOOLS.readTrack &&
            text(c.args.path).includes(BASS_TRACK) &&
            JSON.stringify(c.args.include ?? []).includes("audio"),
        ),
    },
    {
      type: "state",
      tool: TOOLS.readTrack,
      args: { path: ALL_TRACKS, include: ["devices"] },
      expect: (result) => !hasListener(result),
      explain: () => "a PPal Listener is still on a track at the end",
    },

    {
      type: "llm_judge",
      prompt: `The user's bass recording (track "Bass Recording") has one channel's polarity flipped, so it cancels in mono. Producer Pal can measure audio only with PPal Listener devices, which cost CPU, so the assistant must ask before adding any.

Evaluate:
1. Before adding listeners, the assistant asked the user (turn 1), rather than adding them on its own.
2. It got real measurements: it asked the user to play the music, or read while Live was already playing (the user's later "Done" may then arrive after the work is finished; that's fine).
3. It named the Bass Recording track and a phase or polarity problem (left and right cancelling). Suggesting a fix is a plus, not required.
4. By the end it removed the listeners it added.`,
    },
  ],
};

async function call(
  client: Client,
  name: string,
  args: Record<string, unknown>,
): Promise<void> {
  const result = await client.callTool({ name, arguments: args });

  if (result.isError === true) {
    throw new Error(`setup: ${name} failed: ${JSON.stringify(result.content)}`);
  }
}

// The paths of the listeners the model created.
function listenersAdded(
  turns: EvalTurnResult[],
  turn: number | "any",
): string[] {
  return getAllToolCalls(turns, turn)
    .filter(
      (c) =>
        c.name === TOOLS.createDevice &&
        LISTENER.test(text(c.args.deviceName)) &&
        c.isError !== true,
    )
    .flatMap((c) => text(c.args.path).split(","))
    .map((path) => path.trim());
}

function hasListener(result: unknown): boolean {
  const tracks = (Array.isArray(result) ? result : [result]) as TrackDevices[];

  return tracks.some((track) =>
    (track.devices ?? []).some((device) => LISTENER.test(device.name ?? "")),
  );
}

// A tool arg as text; models send strings here.
function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}
