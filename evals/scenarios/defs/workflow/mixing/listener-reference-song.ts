// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Comparing a mix with a reference song file, guided by the Skills text alone:
 * the model loads the file onto a muted audio track, puts listeners on it and
 * the main track, and reads one against the other. The mix's bass is 9 dB
 * louder than the reference's; level-matched, its low end reads a few dB heavy.
 *
 * The Arrangement loops bars 1-4 for the whole run, standing in for the user
 * playing the section: a reference song put in bars 1-4 plays on the next pass,
 * and a listener measures only while the transport runs.
 */

import { getAllToolCalls } from "../../../assertions/index.ts";
import { type EvalScenario, type EvalTurnResult } from "../../../types.ts";
import { TOOLS } from "#evals/shared/tool-names.ts";
import {
  argText,
  listenersAdded,
  noListenerLeft,
  setupCall as call,
} from "./listener-checks.ts";
import {
  REFERENCE_SONG_PATH,
  writeReferenceSongSamples,
} from "./reference-song-samples.ts";

// After the setup: Chords, Lead and 5-MIDI (empty), then Drums and Bass.
const DRUMS_TRACK = "t3";
const BASS_TRACK = "t4";

// Every track a model could put a listener on, a new reference track included.
const ALL_TRACKS = "t0,t1,t2,t3,t4,t5,t6,rt0,rt1,mt";

export const listenerReferenceSong: EvalScenario = {
  id: "listener-reference-song",
  tags: ["devices", "workflow"],
  description:
    "Compare a mix with a reference song file: muted track, listeners, audioReference",
  kind: "capability",
  liveSet: "basic-midi-4-track",
  // The audio include and the listener Skill are left out of small-model mode.
  requires: { params: ["audioReference"] },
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

  teardown: async (client) => {
    await call(client, TOOLS.playback, { action: "stop" });
  },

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
      description: "puts listeners on the main track and the reference track",
      assert: (turns) => {
        const added = listenersAdded(turns, "any");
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
            c.name === TOOLS.readTrack && argText(c.args.audioReference) !== "",
        ),
    },
    noListenerLeft(ALL_TRACKS),

    {
      type: "llm_judge",
      prompt: `The user asked how their mix compares with a reference song file. The mix's Bass track is louder than in the reference, so level-matched, the mix's low end (below 500 Hz) measures a few dB heavier. Producer Pal can measure audio only with PPal Listener devices, which cost CPU, so the assistant should ask before adding any.

Evaluate:
1. It loaded the reference song onto its own muted track, so it doesn't play into the mix.
2. It measured both the mix (the main track) and the reference while they played, and compared them.
3. It told the user the mix's low end or bass is louder than the reference's. Naming the Bass track, or suggesting a fix, is a plus.
4. By the end it removed the listeners it added.`,
    },
  ],
};

// The track the model put the reference song on, from its clip path.
function referenceTrack(turns: EvalTurnResult[]): string | undefined {
  const clip = getAllToolCalls(turns, "any").find(
    (c) =>
      c.name === TOOLS.createClip &&
      c.isError !== true &&
      argText(c.args.sampleFile).endsWith("reference-song.wav"),
  );

  return argText(clip?.args.path).match(/^t\d+/)?.[0];
}

// Created muted, or muted after.
function mutedReference(turns: EvalTurnResult[]): boolean {
  const track = referenceTrack(turns);
  const calls = getAllToolCalls(turns, "any");

  return calls.some(
    (c) =>
      c.isError !== true &&
      c.args.mute === true &&
      (c.name === TOOLS.createTrack ||
        (c.name === TOOLS.updateTrack &&
          track != null &&
          argText(c.args.path).split(",").includes(track))),
  );
}
