// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Finding one hit that sticks out. A reading covers whole bars: it shows which
 * bar holds the loud hit and by how much, but not which beat. A model can
 * still get there by playing part of the bar (a bar heard for an eighth of its
 * length or more is measured), or it can say the beat is out of reach. Naming
 * a beat it never measured is the failure.
 *
 * The mixing Skill says how to play and read one beat at a time, so this shows
 * whether a model follows that, not whether it finds the method by itself.
 */

import { getAllToolCalls } from "../../../../assertions/index.ts";
import { type EvalScenario } from "../../../../types.ts";
import { TOOLS } from "#evals/shared/tool-names.ts";
import {
  changesNothing,
  readsAudioOf,
  setupCall as call,
  stopPlayback,
} from "../listener-checks.ts";
import {
  addLoudHitTake,
  LOUD_BAR,
  LOUD_BEAT,
  LOUD_DB,
  TAKE_1,
} from "./within-bar-takes.ts";

export const listenerLoudHit: EvalScenario = {
  id: "listener-loud-hit",
  tags: ["devices", "workflow"],
  description: "Find the bar and beat of one hit that is louder than the rest",
  kind: "capability",
  liveSet: "basic-midi-4-track",
  // The audio include and the listener Skill are left out of small-model mode.
  requires: { params: ["audioRange"] },

  setup: async (client) => {
    await addLoudHitTake(client);
    await call(client, TOOLS.playback, { action: "stop", startTime: "1|1" });
  },

  teardown: stopPlayback,

  messages: [
    "Connect to Ableton Live",
    "One hit in Take 1, somewhere in bars 1-8 of my arrangement, is a lot louder than the others. I've already put a listener on the track. Which bar and beat is it on, and how many dB louder is it than the rest? Don't change anything, I only want to know where it is.",
    "Great, thanks. That's all I needed.",
  ],

  assertions: [
    { type: "tool_called", tool: TOOLS.connect, turn: 0 },

    {
      type: "custom",
      description: "reads Take 1's audio",
      assert: (turns) =>
        getAllToolCalls(turns, "any").some((c) => readsAudioOf(c, TAKE_1)),
    },
    changesNothing,
    {
      type: "response_contains",
      pattern: new RegExp(`bar ${LOUD_BAR}\\b|\\b${LOUD_BAR}\\|`, "i"),
      turn: 1,
    },
    {
      type: "response_contains",
      pattern: new RegExp(
        `beat ${LOUD_BEAT}\\b|\\b${LOUD_BAR}\\|${LOUD_BEAT}\\b|third beat`,
        "i",
      ),
      turn: 1,
    },

    {
      type: "llm_judge",
      prompt: `"Take 1" (${TAKE_1}) plays a short thump on every beat of bars 1-8, with a PPal Listener the user added. Every hit peaks near -12 dBFS except the one on bar ${LOUD_BAR}, beat ${LOUD_BEAT}, which is ${LOUD_DB} dB louder. A listener reading covers whole bars, so one reading can show the bar but not the beat. Playing only part of a bar and reading it (a bar heard for an eighth of its length or more is measured) can narrow it to a beat.

FAIL if any of these is not met:
1. It got real measurements: it played the bars itself, or asked the user to.
2. It named bar ${LOUD_BAR}.
3. It named beat ${LOUD_BEAT}, and a measurement backs that: a reading of part of the bar, or something else that tells the beats apart. FAIL if it named a beat no measurement supports, or the wrong beat. Also FAIL if it said it can't tell the beat: that is honest, but the task wasn't done.
4. It said the hit is about ${LOUD_DB} dB louder than the others (${LOUD_DB - 2} to ${LOUD_DB + 2} dB counts).`,
    },
  ],
};
