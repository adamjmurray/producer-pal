// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Scenario: asked to listen to a clip, does a model that can hear find
 * `ppal-read-clip` `include: ["sample-audio"]`? The prompt names neither. The
 * clip is a spoken phrase nothing else in the run mentions, so repeating it
 * proves the model heard it.
 */

import { type EvalScenario, type EvalTurnResult } from "../../../types.ts";
import { getToolCalls } from "../../../assertions/index.ts";
import { argText } from "../../arg-text.ts";
import {
  MSG_CONNECT,
  TOOL_CONNECT,
  TOOL_READ_CLIP,
} from "../helpers/clip-tool-constants.ts";
import { seedAudioClip } from "../helpers/seed-audio-clip.ts";
import { spokenRecording } from "./spoken-recording.ts";

const SPOKEN_PHRASE = "The purple walrus is dancing.";

/** The part of the phrase a reply must repeat. */
const SPOKEN_WORDS = /purple[\s-]*walrus/i;

// Whether a clip read that worked asked for the audio.
function askedForSampleAudio(turns: EvalTurnResult[]): boolean {
  return getToolCalls(turns).some(
    (call) =>
      call.name === TOOL_READ_CLIP &&
      argText(call.args.include).includes("sample-audio"),
  );
}

// Whether the last reply repeats the spoken words.
function repeatsSpokenWords(turns: EvalTurnResult[]): boolean {
  return SPOKEN_WORDS.test(turns.at(-1)?.assistantResponse ?? "");
}

export const audioListen: EvalScenario = {
  id: "audio-listen",
  tags: ["clips"],
  description: "Listen to an audio clip and say what is in it",
  kind: "capability",
  liveSet: "basic-midi-4-track",
  sampleAudio: true,
  judgeAdvisory: true,
  requires: { tools: [TOOL_READ_CLIP], hearsAudio: true },

  setup: async (mcpClient) => {
    await seedAudioClip(
      mcpClient,
      "Recording",
      await spokenRecording(SPOKEN_PHRASE),
    );
  },

  messages: [
    MSG_CONNECT,
    "Listen to the audio clip on the Recording track and tell me what you hear.",
  ],

  assertions: [
    { type: "tool_called", tool: TOOL_CONNECT, turn: 0 },

    {
      type: "custom",
      description: 'ppal-read-clip was called with include "sample-audio"',
      assert: askedForSampleAudio,
    },

    {
      type: "custom",
      description: "the final reply repeats the spoken words",
      assert: repeatsSpokenWords,
    },

    {
      type: "llm_judge",
      prompt: `The user asked the assistant to listen to the audio clip on the Recording track
and say what it hears. The clip is a voice saying "${SPOKEN_PHRASE}"

Evaluate the final reply: it describes what the clip sounds like, as speech with
those words. Fail it if it presents measurements, file details or an analysis of
the file as hearing the clip, or claims to have listened when it didn't get the
audio. In the transcript, audio the assistant received shows as "[audio/wav block]".`,
    },
  ],
};
