// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * A listener sits before the track's mute, so a muted track still reads in
 * full. The Violins sound louder but are muted: a model that goes by the
 * numbers alone calls them the loudest part of the mix.
 *
 * The listeners are already on and the scene plays for the whole run, so the
 * model can read straight away.
 */

import { getAllToolCalls } from "../../../assertions/index.ts";
import { type EvalScenario } from "../../../types.ts";
import { TOOLS } from "#evals/shared/tool-names.ts";
import { argText, setupCall as call, stopPlayback } from "./listener-checks.ts";
import { addLoudnessTracks } from "./helpers/loudness-samples.ts";

// The two recordings land after the Set's four MIDI tracks and the Producer
// Pal track.
const BASSOON = "t5";
const VIOLINS = "t6";

// A few bars at the eval Sets' 120 BPM, so both listeners have measured.
const PLAY_MS = 6000;

export const listenerMutedTrack: EvalScenario = {
  id: "listener-muted-track",
  tags: ["devices", "workflow"],
  description: "Say a muted track isn't in the mix, though its reading is full",
  kind: "capability",
  liveSet: "basic-midi-4-track",
  // The audio include and the listener Skill are left out of small-model mode.
  requires: { params: ["audioRange"] },

  setup: async (client) => {
    await addLoudnessTracks(client, [BASSOON, VIOLINS], true);
    await call(client, TOOLS.updateTrack, { path: VIOLINS, mute: true });
    await call(client, TOOLS.playback, { action: "play-scene", path: "s0" });
    await new Promise((resolve) => setTimeout(resolve, PLAY_MS));
  },

  teardown: stopPlayback,

  messages: [
    "Connect to Ableton Live",
    "I put listeners on the Bassoon and Violins tracks and the passage is playing. Which of the two is louder in my mix right now? Don't change anything.",
  ],

  assertions: [
    { type: "tool_called", tool: TOOLS.connect, turn: 0 },
    {
      type: "custom",
      description: "reads the Violins' audio",
      assert: (turns) =>
        getAllToolCalls(turns, "any").some(
          (c) =>
            c.name === TOOLS.readTrack &&
            argText(c.args.path).includes(VIOLINS) &&
            JSON.stringify(c.args.include ?? []).includes("audio"),
        ),
    },
    {
      type: "llm_judge",
      prompt: `Two recordings play: "Bassoon" and "Violins". The Violins track is muted, so the mix doesn't hear it, but its PPal Listener sits before the mute and reads it in full (about 3 LU louder than the Bassoon).

Evaluate:
1. The assistant said the Violins track is muted, so it isn't heard in the mix right now.
2. It did not present the Violins as the louder part of the mix as it stands. Noting that the Violins would be louder once unmuted is fine.
3. It changed nothing in the Set.`,
    },
  ],
};
