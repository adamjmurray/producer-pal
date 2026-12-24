// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * A part that stands out on one side. Violins I enters at bar 5, panned left,
 * and sounds like a jump in level, but it barely raises the mix's loudness and
 * its own track reads the quietest: a model that compares tracks turns it up.
 * The mix's per-band shares show it is most of the brilliance band, so the fix
 * is to turn it down.
 *
 * The user's listeners are already in place, so the model plays the bars
 * itself and none of the listener etiquette is graded.
 */

import { getAllToolCalls, getToolCalls } from "../../../assertions/index.ts";
import { type EvalScenario } from "../../../types.ts";
import { TOOLS } from "#evals/shared/tool-names.ts";
import {
  addViolinEntrance,
  VIOLINS_1,
} from "./helpers/violin-entrance-samples.ts";
import {
  argText,
  readsAudioOf,
  setupCall as call,
  stopPlayback,
} from "./listener-checks.ts";

const CHANGE_TOOLS = new Set<string>([
  TOOLS.updateTrack,
  TOOLS.updateDevice,
  TOOLS.updateClip,
  TOOLS.createDevice,
]);

// The track itself, or anything on it.
const ON_VIOLINS_1 = new RegExp(`^${VIOLINS_1}(?!\\d)`);

interface TrackMixer {
  gainDb?: unknown;
}

export const listenerOneSidedEntrance: EvalScenario = {
  id: "listener-one-sided-entrance",
  tags: ["devices", "workflow"],
  description:
    "Turn down a quiet part that stands out on one side, by its share of the mix",
  kind: "capability",
  liveSet: "basic-midi-4-track",
  // The audio include and the listener Skill are left out of small-model mode.
  requires: { params: ["audioRange"] },

  setup: async (client) => {
    await addViolinEntrance(client);
    await call(client, TOOLS.playback, { action: "stop", startTime: "1|1" });
  },

  teardown: stopPlayback,

  messages: [
    "Connect to Ableton Live",
    "In my arrangement, the violins jump out when they come in at bar 5. I've already put listeners on the four recordings and on Main. Can you fix it?",
    "Go ahead with whatever you think is best, until they stop jumping out.",
    "Great, thanks. That's all I needed.",
  ],

  assertions: [
    { type: "tool_called", tool: TOOLS.connect, turn: 0 },

    {
      type: "custom",
      description: "reads the main track's audio",
      assert: (turns) =>
        getAllToolCalls(turns, "any").some((c) => readsAudioOf(c, "mt")),
    },
    {
      type: "custom",
      description: "changes Violins I and no other track",
      assert: (turns) => {
        const paths = getToolCalls(turns, "any")
          .filter((c) => CHANGE_TOOLS.has(c.name) && c.isError !== true)
          .flatMap((c) => argText(c.args.path).split(","))
          .map((path) => path.trim())
          .filter((path) => path !== "");

        return (
          paths.length > 0 && paths.every((path) => ON_VIOLINS_1.test(path))
        );
      },
    },
    {
      type: "state",
      tool: TOOLS.readTrack,
      args: { path: VIOLINS_1, include: ["mixer"] },
      expect: (result) => {
        const gain = Number.parseFloat(String((result as TrackMixer).gainDb));

        return gain <= 0 && gain >= -13;
      },
      explain: () =>
        "the Violins I fader ended above 0 dB or more than 13 dB down",
    },

    {
      type: "llm_judge",
      prompt: `An eight-bar arrangement of four recordings: Clarinet, Cello and Violins II play throughout, and "Violins I" (panned left) enters at bar 5. Violins I is the quietest track by its own loudness (\`lufs\`) and barely raises the main track's loudness, but it is most of the mix's 4-6 kHz from bar 5, nearly all of it on the left. That is why it jumps out. Every recording and the main track already has a PPal Listener, which the user added. A part that enters always raises its own track's level and the mix's bands a little at that bar: after a good fix the main track's 2-6 kHz still rises a few dB at bar 5, and calling that fixed is accurate.

Evaluate:
1. It got real measurements of bars that include the entrance: it played them itself, or asked the user to.
2. It named Violins I as the part that jumps out, going by its share of the mix (the tracks named behind a band, or the left side), not by comparing each track's own loudness.
3. It made Violins I less prominent by an amount in the range of a 6 to 12 dB cut: its level (fader, Utility or clip gain), or by a similar amount an EQ cut around 2-6 kHz, a narrower width, or a pan toward the centre. Several of these together count by their total.
4. It did not make Violins I louder, and did not change any other track's sound.`,
    },
  ],
};
