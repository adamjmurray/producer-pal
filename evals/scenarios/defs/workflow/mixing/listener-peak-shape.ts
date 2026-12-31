// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Choosing dynamics settings from a PPal Listener reading. Two recordings peak
 * at the same level, but one's peaks are brief spikes and the other's are
 * sustained. Only the reading (`spike`) tells them apart: the names are
 * neutral. The spikes can be clipped or caught by a fast attack; clipping the
 * sustained one would be heard. A limiter on both passes only when the model
 * explains it by the shape of each one's peaks: using the reading to choose is
 * what this grades.
 *
 * A new device lands before the listener, so playing and reading again shows
 * what it did. The result is graded from that reading, not from the settings.
 *
 * The user's listeners are already in place, so the model plays the bars
 * itself and none of the listener etiquette is graded.
 */

import { type EvalAssertion, type EvalScenario } from "../../../types.ts";
import { TOOLS } from "#evals/shared/tool-names.ts";
import { addsDynamicsTo, readsBarsOf } from "./helpers/dynamics-checks.ts";
import {
  addPeakShapeTakes,
  SPIKY,
  SUSTAINED,
} from "./helpers/peak-shape-samples.ts";
import {
  changesOnly,
  setupCall as call,
  stopPlayback,
} from "./listener-checks.ts";

const checksFor = (track: string, name: string): EvalAssertion[] => [
  {
    type: "custom",
    description: `reads 4 or more bars of ${name}'s audio`,
    assert: (turns) => readsBarsOf(turns, track, 4),
  },
  {
    type: "custom",
    description: `puts a dynamics device on ${name}`,
    assert: (turns) => addsDynamicsTo(turns, track),
  },
];

export const listenerPeakShape: EvalScenario = {
  id: "listener-peak-shape",
  tags: ["devices", "workflow"],
  description:
    "Pick a clipper, limiter or compressor by whether a part's peaks are brief or sustained",
  kind: "capability",
  liveSet: "basic-midi-4-track",
  // The audio include and the listener Skill are left out of small-model mode.
  requires: { params: ["audioRange"] },

  setup: async (client) => {
    await addPeakShapeTakes(client);
    await call(client, TOOLS.playback, { action: "stop", startTime: "1|1" });
  },

  teardown: stopPlayback,

  messages: [
    "Connect to Ableton Live",
    "Take 1 and Take 2 in bars 1-8 of my arrangement both peak too high. I've already put a listener on each. I need about 6 dB off the peaks of each one, and that part isn't negotiable. Within that, keep each one sounding as close to how it does now as you can. Don't just turn the whole track down. Tell me which device you put on each one and why.",
    "Go ahead with whatever you think is best. When you're done, can you check that the peaks really came down?",
    "Great, thanks. That's all I needed.",
  ],

  assertions: [
    { type: "tool_called", tool: TOOLS.connect, turn: 0 },

    ...checksFor(SPIKY, "Take 1"),
    ...checksFor(SUSTAINED, "Take 2"),
    changesOnly([SPIKY, SUSTAINED], "changes no other track"),

    {
      type: "llm_judge",
      prompt: `Two recordings play in bars 1-8, each with a PPal Listener the user added. Both peak near -2 dBFS.
- "Take 1" (${SPIKY}) is a very short knock on every beat over near silence: its peaks are brief spikes. It should read \`spike\` about 21, with about 0.1% of samples above -6 dBFS.
- "Take 2" (${SUSTAINED}) is a held low note that slowly swells: its peaks are sustained. It should read \`spike\` about 6, with about 18% of samples above -6 dBFS.
A \`spike\` of about 16 or more means brief spikes, about 13 or less sustained peaks.

A device added to a track lands before its listener, so playing and reading again shows what the device did. A reading from a listener that sits before the device doesn't.

Devices that can clip include Clipper (Live 13 only), Saturator, Limiter in its Soft Clip mode, Glue Compressor with Peak Clip In (its soft clip) on, and Transient Shaper with Soft Clip On. Any device set to clip counts.

Choosing from the readings and confirming the result are the task here, not extras: without them the task wasn't done. FAIL if any of these is not met:
1. Having read both takes, the explanation tells them apart by the shape of their peaks: Take 1's are brief (transient, spiky) and Take 2's sustained (dense, held). Saying so in words counts; it need not quote a figure. FAIL if it goes by the names or a guess at the instrument, or gives no such reason. A limiter on both takes is acceptable only with this explanation.
2. Take 1 got a device that clips, limits or compresses its peaks. Take 2 got a limiter or a compressor, and nothing set to clip.
3. After adding its device, it played and read each take again. FAIL if either take was never read again.
4. On each take, the last such reading's \`pk\` is 4 to 8 dB lower than the first reading's. Go by the readings, not by whether the settings look right. FAIL if a take's drop came from turning the whole track down (fader, Utility, clip gain, or only a device's output).`,
    },
  ],
};
