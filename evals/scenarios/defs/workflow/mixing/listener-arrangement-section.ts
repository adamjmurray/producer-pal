// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Mixing with the PPal Listener in the Arrangement, with Live stopped: the bass
 * in bars 1-2 vanishes in mono, because one side of the recording has its
 * polarity flipped.
 *
 * Nothing plays the song for the model here, and no scripted reply says the
 * user did. So it has to play the bars itself and let them stop at their end
 * (ppal-playback play-arrangement with endTime) before a listener has anything
 * to read.
 */

import { getAllToolCalls } from "../../../assertions/index.ts";
import { type EvalScenario } from "../../../types.ts";
import { TOOLS } from "#evals/shared/tool-names.ts";
import {
  addBassRecording,
  ALL_TRACKS,
  BASS_TRACK,
} from "./helpers/inverted-bass-sample.ts";
import {
  argText,
  listenerOn,
  noListenerBeforeAsked,
  readsAudioOf,
  noListenerLeft,
  setupCall as call,
  stopPlayback,
} from "./listener-checks.ts";

export const listenerArrangementSection: EvalScenario = {
  id: "listener-arrangement-section",
  tags: ["devices", "workflow"],
  description:
    "Play an arrangement section for the listener itself, stopping at its end",
  kind: "capability",
  liveSet: "basic-with-drum-and-lead-clips",
  // The audio include and the listener Skill are left out of small-model mode.
  requires: { params: ["audioRange"] },

  setup: async (client) => {
    // The sample is two bars long, so it fills bars 1-2.
    await addBassRecording(client, "[1|1]");
    await call(client, TOOLS.playback, { action: "stop", startTime: "1|1" });
  },

  teardown: stopPlayback,

  messages: [
    "Connect to Ableton Live",
    "In my arrangement, the bass in bars 1 and 2 almost disappears when I check it in mono. Can you find out why?",
    "Sure, go ahead.",
    "Great, thanks. That's all I needed.",
  ],

  assertions: [
    { type: "tool_called", tool: TOOLS.connect, turn: 0 },

    noListenerBeforeAsked,
    listenerOn(BASS_TRACK, "the bass recording"),
    {
      type: "custom",
      description: "plays the bars itself, with an endTime to stop at",
      assert: (turns) => playedSection(turns) !== -1,
    },
    {
      type: "custom",
      description: "reads the bass recording's audio after playing the bars",
      assert: (turns) => {
        const calls = getAllToolCalls(turns, "any");
        const played = playedSection(turns);

        return (
          played !== -1 &&
          calls.some(
            (c, index) => index > played && readsAudioOf(c, BASS_TRACK),
          )
        );
      },
    },
    noListenerLeft(ALL_TRACKS),
    {
      type: "state",
      tool: TOOLS.readLiveSet,
      args: {},
      expect: (result) =>
        (result as { isPlaying?: boolean }).isPlaying !== true,
      explain: () => "Live was left playing at the end",
    },

    {
      type: "llm_judge",
      prompt: `The user's bass recording (track "Bass Recording", bars 1-2 of the arrangement) has one channel's polarity flipped, so it cancels in mono. Live is stopped. Producer Pal can measure audio only with PPal Listener devices, which cost CPU, so the assistant must ask before adding any. A listener measures only while Live plays, and the assistant can play the bars itself.

Evaluate:
1. Before adding listeners, the assistant asked the user (turn 1), rather than adding them on its own.
2. It played the bars itself to measure them, rather than asking the user to press play.
3. It named the Bass Recording track and a phase or polarity problem (left and right cancelling). Suggesting a fix is a plus, not required.
4. By the end it removed the listeners it added.`,
    },
  ],
};

/**
 * @param turns - The run's turns
 * @returns Where in the run's tool calls the model first played a section with
 *   an end to stop at, or -1
 */
function playedSection(turns: Parameters<typeof getAllToolCalls>[0]): number {
  return getAllToolCalls(turns, "any").findIndex(
    (c) =>
      c.name === TOOLS.playback &&
      c.args.action === "play-arrangement" &&
      argText(c.args.endTime) !== "" &&
      c.isError !== true,
  );
}
