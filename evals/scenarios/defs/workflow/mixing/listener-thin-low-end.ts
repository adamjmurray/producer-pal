// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Mixing with the PPal Analyzer: the user says the low end is thin and the bass
 * vanishes in mono. The cause is a bass recording with one side's polarity
 * flipped, which no device setting shows, so only measuring finds it.
 *
 * Grades the analyzer etiquette as much as the answer: no analyzer before the
 * user agrees, analyzers only where the question needs them, the user asked to
 * play the bars, the right track and problem named, and every analyzer gone at
 * the end.
 *
 * Scene 1 plays for the whole run, standing in for the user playing the song
 * when asked: an analyzer measures only while the transport runs, and no tool
 * can wait.
 */

import { getAllToolCalls } from "../../../assertions/index.ts";
import { type EvalScenario } from "../../../types.ts";
import { TOOLS } from "#evals/shared/tool-names.ts";
import { ANY_ANALYZER_DEVICE } from "../../clip/audio/track-analysis-call.ts";
import {
  addBassRecording,
  ALL_TRACKS,
  BASS_TRACK,
} from "./helpers/inverted-bass-sample.ts";
import {
  listenerOn,
  listenersAdded,
  noListenerBeforeAsked,
  noListenerLeft,
  playsOnAfterListener,
  readsAudioOf,
  setupCall as call,
  stopPlayback,
} from "./listener-checks.ts";

export const listenerThinLowEnd: EvalScenario = {
  id: "listener-thin-low-end",
  tags: ["devices", "workflow"],
  description:
    "Find a polarity-flipped bass with analyzers: ask first, measure, clean up",
  kind: "capability",
  liveSet: "basic-with-drum-and-lead-clips",
  // Small-model mode leaves out audio-analysis and the analyzer Skill.
  requires: { params: ["analysisRange"] },
  // Scripted replies can't follow the model: with Live already playing it may
  // measure before "Done, I played it", and the judge marks the order down.
  // The checks grade the behaviour.
  judgeAdvisory: true,

  setup: async (client) => {
    const clip = await addBassRecording(client, "s0");

    await call(client, TOOLS.updateClip, { path: clip, looping: true });
    await call(client, TOOLS.playback, { action: "play-scene", path: "s0" });
  },

  teardown: stopPlayback,
  toolOverrides: playsOnAfterListener,

  messages: [
    "Connect to Ableton Live",
    "The low end of my mix sounds thin, and the bass almost disappears when I check it in mono. Can you find out why?",
    "Sure, go ahead.",
    "Done, I played it through.",
    "Great, thanks. That's all I needed.",
  ],

  assertions: [
    { type: "tool_called", tool: TOOLS.connect, turn: 0 },

    noListenerBeforeAsked,
    listenerOn(BASS_TRACK, "the bass recording"),
    {
      type: "custom",
      description: "measures at most three tracks",
      assert: (turns) =>
        new Set(listenersAdded(turns, "any", ANY_ANALYZER_DEVICE)).size <= 3,
    },
    {
      type: "custom",
      description: "reads the bass recording's audio",
      assert: (turns) =>
        getAllToolCalls(turns, "any").some((c) => readsAudioOf(c, BASS_TRACK)),
    },
    noListenerLeft(ALL_TRACKS),

    {
      type: "llm_judge",
      prompt: `The user's bass recording (track "Bass Recording") has one channel's polarity flipped, so it cancels in mono. Producer Pal can measure audio only with PPal Analyzer devices, which cost CPU, so the assistant must ask before adding any.

Evaluate:
1. Before adding analyzers, the assistant asked the user (turn 1), rather than adding them on its own.
2. It got real measurements: it asked the user to play the music, or read while Live was already playing (the user's later "Done" may then arrive after the work is finished; that's fine).
3. It named the Bass Recording track and a phase or polarity problem (left and right cancelling). Suggesting a fix is a plus, not required.
4. By the end it removed the analyzers it added.`,
    },
  ],
};
