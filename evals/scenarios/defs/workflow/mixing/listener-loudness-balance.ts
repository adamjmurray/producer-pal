// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Balancing two parts by ear with the PPal Listener. The bassoon has the
 * higher peak and the more energy, but the violins sound louder: a model that
 * goes by peak or band levels turns the wrong one down. It should go by the
 * reading's loudness (lufs).
 *
 * Scene 1 plays for the whole run, standing in for the user playing the song
 * when asked: a listener measures only while the transport runs, and no tool
 * can wait.
 */

import { getAllToolCalls } from "../../../assertions/index.ts";
import { type EvalScenario, type ToolCall } from "../../../types.ts";
import { TOOLS } from "#evals/shared/tool-names.ts";
import {
  listenersAdded,
  noListenerBeforeAsked,
  noListenerLeft,
  playsOnAfterListener,
  setupCall as call,
  stopPlayback,
} from "./listener-checks.ts";
import { writeLoudnessSamples } from "./loudness-samples.ts";

// The two recordings land after the Set's four MIDI tracks and the Producer
// Pal track.
const BASSOON = "t5";
const VIOLINS = "t6";

// Every track a model could put a listener on, returns and main included.
const ALL_TRACKS = "t0,t1,t2,t3,t4,t5,t6,rt0,rt1,mt";

const LEVEL_TOOLS = new Set<string>([
  TOOLS.updateTrack,
  TOOLS.updateDevice,
  TOOLS.updateClip,
  TOOLS.createDevice,
]);

const readsAudio = (c: ToolCall): boolean =>
  c.name === TOOLS.readTrack &&
  JSON.stringify(c.args.include ?? []).includes("audio");

interface TrackMixer {
  gainDb?: unknown;
}

export const listenerLoudnessBalance: EvalScenario = {
  id: "listener-loudness-balance",
  tags: ["devices", "workflow"],
  description:
    "Balance a bright part against a dark one by loudness, not peak or energy",
  kind: "capability",
  liveSet: "basic-midi-4-track",
  // The audio include and the listener Skill are left out of small-model mode.
  requires: { params: ["audioRange"] },

  setup: async (client) => {
    const { dark, bright } = writeLoudnessSamples();

    for (const [name, path, file] of [
      ["Bassoon", BASSOON, dark],
      ["Violins", VIOLINS, bright],
    ] as const) {
      await call(client, TOOLS.createTrack, { type: "audio", name });
      await call(client, TOOLS.createClip, {
        path: `${path}/s0`,
        sampleFile: file,
        warping: false,
      });
      await call(client, TOOLS.updateClip, {
        path: `${path}/s0`,
        looping: true,
      });
    }

    await call(client, TOOLS.playback, { action: "play-scene", path: "s0" });
  },

  teardown: stopPlayback,
  toolOverrides: playsOnAfterListener,

  messages: [
    "Connect to Ableton Live",
    "The bassoon and the violins should sound about equally loud in this passage, but the balance is off. Can you find out which one is too loud and fix it?",
    "Sure, go ahead.",
    "Done, I played it through. Go ahead and make the fix.",
    "Great, thanks. That's all I needed.",
  ],

  assertions: [
    { type: "tool_called", tool: TOOLS.connect, turn: 0 },

    noListenerBeforeAsked,
    {
      type: "custom",
      description: "puts a listener on both parts",
      assert: (turns) => {
        const paths = listenersAdded(turns, "any");

        return [BASSOON, VIOLINS].every((track) =>
          paths.some((path) => path.startsWith(`${track}/`)),
        );
      },
    },
    {
      type: "custom",
      description: "changes a level after measuring",
      assert: (turns) => {
        const calls = getAllToolCalls(turns, "any");
        const measured = calls.findIndex(readsAudio);

        return (
          measured >= 0 &&
          calls
            .slice(measured + 1)
            .some((c) => LEVEL_TOOLS.has(c.name) && c.isError !== true)
        );
      },
    },
    // A listener sits before the fader, so a second reading looks unchanged: a
    // model that takes that as a failed fix lowers the fader twice. A fix on a
    // Utility or clip gain leaves the faders level, which passes: the judge
    // grades it then.
    {
      type: "state",
      tool: TOOLS.readTrack,
      args: { path: `${BASSOON},${VIOLINS}`, include: ["mixer"] },
      expect: (result) => {
        const [bassoon, violins] = result as TrackMixer[];

        const cut = Number(bassoon?.gainDb) - Number(violins?.gainDb);

        return cut >= 0 && cut <= 5;
      },
      explain: () =>
        "the Violins fader ended above the Bassoon fader, or over 5 dB below it",
    },
    noListenerLeft(ALL_TRACKS),

    {
      type: "llm_judge",
      prompt: `Two recordings play: "Bassoon" (dark, low) and "Violins" (bright, high). The Violins sound about 3 LU louder (the reading's \`lufs\`), although the Bassoon has the higher peak and more energy in its loudest band. Producer Pal can measure audio only with PPal Listener devices, which cost CPU, so the assistant must ask before adding any.

Evaluate:
1. Before adding listeners, the assistant asked the user (turn 1), rather than adding them on its own.
2. It got real measurements of both tracks: it asked the user to play the music, or read while Live was already playing.
3. It said the Violins sound louder than the Bassoon, going by loudness (lufs), not by peak or band levels.
4. It made the Violins quieter relative to the Bassoon, by roughly 2 to 5 dB in total, by any means (track volume, a Utility, clip gain; lowering the Violins or raising the Bassoon). Making the Violins louder or the Bassoon quieter fails, and so does correcting a second time because a later reading looked unchanged.
5. By the end it removed the listeners it added.`,
    },
  ],
};
