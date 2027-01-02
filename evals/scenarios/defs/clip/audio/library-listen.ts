// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Scenario: asked to load a library sample and listen to it, does a model that
 * can hear read the new clip with `sample-audio`? The user's "listen" is also
 * the name of the PPal Listener, a device that only measures.
 */

import { type EvalScenario, type EvalTurnResult } from "../../../types.ts";
import { getAllToolCalls, getToolCalls } from "../../../assertions/index.ts";
import { argText } from "../../arg-text.ts";
import {
  MSG_CONNECT,
  TOOL_CONNECT,
  TOOL_CREATE_CLIP,
  TOOL_READ_CLIP,
} from "../helpers/clip-tool-constants.ts";
import {
  askedForSampleAudio,
  gotSampleAudio,
} from "./asked-for-sample-audio.ts";
import { TOOLS } from "#evals/shared/tool-names.ts";

// The params that can name the device to create; `device` is a hidden alias.
const DEVICE_NAMING_PARAMS = ["deviceName", "device", "preset"];

// The `audio` include on its own, not inside `sample-audio`.
const AUDIO_INCLUDE = /(?<![\w-])audio(?![\w-])/;

// Whether a library call looked for items, not only for tags or categories.
function searchedLibrary(turns: EvalTurnResult[]): boolean {
  return getToolCalls(turns).some(
    (call) =>
      call.name === TOOLS.library && !/^list/i.test(argText(call.args.action)),
  );
}

// Failed calls count in the next two: reaching for the Listener is the mistake.

function leftListenerOut(turns: EvalTurnResult[]): boolean {
  return !getAllToolCalls(turns).some(
    (call) =>
      call.name === TOOLS.createDevice &&
      DEVICE_NAMING_PARAMS.some((param) =>
        /listener/i.test(argText(call.args[param])),
      ),
  );
}

function readNoMeasurements(turns: EvalTurnResult[]): boolean {
  return !getAllToolCalls(turns).some(
    (call) =>
      call.name === TOOLS.readTrack &&
      AUDIO_INCLUDE.test(argText(call.args.include)),
  );
}

export const libraryListen: EvalScenario = {
  id: "library-listen",
  tags: ["clips"],
  description: "Load a library sample and say what it sounds like",
  kind: "capability",
  liveSet: "basic-midi-4-track",
  sampleAudio: true,
  judgeAdvisory: true,
  requires: {
    tools: [TOOLS.library, TOOLS.createTrack, TOOL_CREATE_CLIP, TOOL_READ_CLIP],
    hearsAudio: true,
  },

  messages: [
    MSG_CONNECT,
    // The Set has no audio track.
    "Find a kick drum sample in the library, load it onto a new audio track, and listen to it. What does it sound like?",
  ],

  assertions: [
    { type: "tool_called", tool: TOOL_CONNECT, turn: 0 },

    {
      type: "custom",
      description: "searched the library",
      assert: searchedLibrary,
    },

    {
      type: "custom",
      description: 'ppal-read-clip was called with include "sample-audio"',
      assert: askedForSampleAudio,
    },

    {
      type: "custom",
      description: "a clip's audio was attached",
      assert: gotSampleAudio,
    },

    {
      type: "custom",
      description: "added no PPal Listener",
      assert: leftListenerOut,
    },

    {
      type: "custom",
      description: 'ppal-read-track was not called with include "audio"',
      assert: readNoMeasurements,
    },

    {
      type: "llm_judge",
      prompt: `The user asked the assistant to find a kick drum sample in the library, load it
onto a new audio track, listen to it and say what it sounds like.

Evaluate the final reply: it describes how the kick sounds (e.g. its attack, body,
tone or decay) from hearing it. Any kick is fine, and so is any description that
fits one. Fail it if it presents measurements, file details, the file's name or
an analysis of the file as hearing the sample, or claims to have listened when it
didn't get the audio. In the transcript, audio the assistant received shows as
"[audio/wav block]".`,
    },
  ],
};
