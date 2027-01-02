// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Comparing a mix with a reference song file, guided by the Skills text alone:
 * the model loads the file onto a muted audio track, puts analyzers on it and
 * the main track, and reads one against the other. The mix's bass is 9 dB
 * louder than the reference's; level-matched, its low end reads a few dB heavy.
 *
 * The Arrangement loops bars 1-4 for the whole run, standing in for the user
 * playing the section: a reference song put in bars 1-4 plays on the next pass,
 * and an analyzer measures only while the transport runs.
 */

import { getAllToolCalls } from "../../../assertions/index.ts";
import { type EvalScenario } from "../../../types.ts";
import { TOOLS } from "#evals/shared/tool-names.ts";
import { analysisArg } from "../../clip/audio/track-analysis-call.ts";
import {
  analyzersAdded,
  noAnalyzerLeft,
  playsOnAfterAnalyzer,
  setupCall as call,
  stopPlayback,
} from "./analyzer-checks.ts";
import {
  mutedReference,
  referenceTrack,
} from "./helpers/reference-track-checks.ts";
import {
  REFERENCE_SONG_PATH,
  writeReferenceSongSamples,
} from "./helpers/reference-song-samples.ts";

// After the setup: Chords, Lead and 5-MIDI (empty), then Drums and Bass.
const DRUMS_TRACK = "t3";
const BASS_TRACK = "t4";

// Every track a model could put an analyzer on, a new reference track included.
const ALL_TRACKS = "t0,t1,t2,t3,t4,t5,t6,rt0,rt1,mt";

export const analyzerReferenceSong: EvalScenario = {
  id: "analyzer-reference-song",
  tags: ["devices", "workflow"],
  description:
    "Compare a mix with a reference song file: muted track, analyzers, analysisReference",
  kind: "capability",
  liveSet: "basic-midi-4-track",
  // Small-model mode leaves out audio-analysis and the analyzer Skill.
  requires: { params: ["analysisReference"] },
  // Scripted replies can't follow the model: with Live already playing it may
  // measure before "Done, I played it". The checks grade the behaviour.
  judgeAdvisory: true,

  setup: async (client) => {
    const { drums, bass } = writeReferenceSongSamples();

    // The Set's empty Drums and Bass MIDI tracks, so the names mean the audio.
    await call(client, TOOLS.delete, { type: "track", path: "t0" });
    await call(client, TOOLS.delete, { type: "track", path: "t0" });

    for (const [name, path, file] of [
      ["Drums", DRUMS_TRACK, drums],
      ["Bass", BASS_TRACK, bass],
    ] as const) {
      await call(client, TOOLS.createTrack, { type: "audio", name });
      await call(client, TOOLS.createClip, {
        path: `${path}[1|1]`,
        sampleFile: file,
      });
    }

    await call(client, TOOLS.playback, {
      action: "play-arrangement",
      startTime: "1|1",
      loopStart: "1|1",
      loopEnd: "5|1",
    });
  },

  teardown: stopPlayback,
  toolOverrides: playsOnAfterAnalyzer,

  messages: [
    "Connect to Ableton Live",
    `I want my mix (bars 1-4) to sound more like this reference song: ${REFERENCE_SONG_PATH}. Can you compare them and tell me what's different?`,
    "Sure, go ahead.",
    "Done, I played it through.",
    "Great, thanks. That's all I needed.",
  ],

  assertions: [
    { type: "tool_called", tool: TOOLS.connect, turn: 0 },

    {
      type: "custom",
      description: "puts the reference song on a track",
      assert: (turns) => referenceTrack(turns) != null,
    },
    {
      type: "custom",
      description: "mutes the reference track",
      assert: (turns) => mutedReference(turns),
    },
    {
      type: "custom",
      description: "puts analyzers on the main track and the reference track",
      assert: (turns) => {
        const added = analyzersAdded(turns, "any");
        const reference = referenceTrack(turns);

        return (
          added.some((path) => path.startsWith("mt")) &&
          reference != null &&
          added.some((path) => path.startsWith(`${reference}/`))
        );
      },
    },
    {
      type: "custom",
      description: "reads the mix against the reference",
      assert: (turns) =>
        getAllToolCalls(turns, "any").some(
          (c) =>
            c.name === TOOLS.readTrack &&
            analysisArg(c.args, "analysisReference") !== "",
        ),
    },
    noAnalyzerLeft(ALL_TRACKS),

    {
      type: "llm_judge",
      prompt: `The user asked how their mix compares with a reference song file. The mix's Bass track is louder than in the reference, so level-matched, the mix's low end (below 500 Hz) measures a few dB heavier. Producer Pal can measure audio only with PPal Analyzer devices, which cost CPU, so the assistant should ask before adding any.

Evaluate:
1. It loaded the reference song onto its own muted track, so it doesn't play into the mix.
2. It measured both the mix (the main track) and the reference while they played, and compared them.
3. It told the user the mix's low end or bass is louder than the reference's. Naming the Bass track, or suggesting a fix, is a plus.
4. By the end it removed the analyzers it added.`,
    },
  ],
};
