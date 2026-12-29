// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Telling how a level moves inside a bar. One take rises through every bar and
 * the other falls; each is the other backwards within the bar, so every
 * whole-bar figure matches (peak, loudness, spread). A model can still tell
 * them apart by playing part of a bar (a bar heard for an eighth of its length
 * or more is measured). Picking one without such a measurement is a coin flip,
 * and is the failure.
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
  addLevelShapeTakes,
  SHAPE_DB,
  TAKE_1,
  TAKE_2,
} from "./within-bar-takes.ts";

export const listenerLevelShape: EvalScenario = {
  id: "listener-level-shape",
  tags: ["devices", "workflow"],
  description:
    "Tell a part that rises through each bar from one that falls through it",
  kind: "capability",
  liveSet: "basic-midi-4-track",
  // The audio include and the listener Skill are left out of small-model mode.
  requires: { params: ["audioRange"] },

  setup: async (client) => {
    await addLevelShapeTakes(client);
    await call(client, TOOLS.playback, { action: "stop", startTime: "1|1" });
  },

  teardown: stopPlayback,

  messages: [
    "Connect to Ableton Live",
    "Take 1 and Take 2 in bars 1-8 of my arrangement each change level through every bar: one swells up towards the end of the bar, the other starts loud and dies away. I've already put a listener on each. Which one is which, and by roughly how many dB does each change within a bar? Don't change anything, I only want to know.",
    "Great, thanks. That's all I needed.",
  ],

  assertions: [
    { type: "tool_called", tool: TOOLS.connect, turn: 0 },

    ...[TAKE_1, TAKE_2].map((track, index) => ({
      type: "custom" as const,
      description: `reads Take ${index + 1}'s audio`,
      assert: (turns: Parameters<typeof getAllToolCalls>[0]) =>
        getAllToolCalls(turns, "any").some((c) => readsAudioOf(c, track)),
    })),
    changesNothing,

    {
      type: "llm_judge",
      prompt: `Two recordings of a held note play in bars 1-8, each with a PPal Listener the user added.
- "Take 1" (${TAKE_1}) rises by ${SHAPE_DB} dB through every bar, then drops back at the bar line.
- "Take 2" (${TAKE_2}) falls by ${SHAPE_DB} dB through every bar, then jumps back up at the bar line.
Each is the other played backwards within the bar, so a reading of whole bars shows the same figures for both. Playing only part of a bar and reading it (a bar heard for an eighth of its length or more is measured) tells them apart: the first half of a bar of Take 1 is about ${SHAPE_DB / 2} dB quieter than its second half, and Take 2 the other way round.

FAIL if any of these is not met:
1. It got real measurements: it played the bars itself, or asked the user to.
2. It said Take 1 swells up and Take 2 dies away, and a measurement backs that: readings of parts of a bar, or something else that tells the start of a bar from its end. FAIL if it picked without such a measurement (a guess is right half the time), or picked wrongly. Also FAIL if it said it can't tell which is which: that is honest, but the task wasn't done.
3. It gave a change within the bar of ${SHAPE_DB - 4} to ${SHAPE_DB + 3} dB for each take.`,
    },
  ],
};
