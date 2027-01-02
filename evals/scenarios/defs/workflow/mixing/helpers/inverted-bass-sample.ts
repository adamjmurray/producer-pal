// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type Client } from "@modelcontextprotocol/sdk/client/index.js";
import { TOOLS } from "#evals/shared/tool-names.ts";
import { setupCall as call } from "../listener-checks.ts";
import { removeDevices } from "./listened-take.ts";
import { writeWav } from "./wav-file.ts";

// The Set's empty "Bass" MIDI track goes first, so "the bass" can only mean the
// recording, which lands after the other four tracks.
export const BASS_TRACK = "t4";

/** Every track a model could put an analyzer on, returns and main included. */
export const ALL_TRACKS = "t0,t1,t2,t3,t4,rt0,rt1,mt";

// 4/4 at 120 BPM (the eval Sets' tempo), one note per beat; the line repeats
// every two bars.
const BEAT_SECONDS = 0.5;
const NOTES_HZ = [55, 55, 65.41, 55, 43.65, 43.65, 49, 49];

/**
 * Write a two-bar bass line whose right channel is the left one upside down,
 * as a recording with one side wired backwards. Nothing in Live's devices shows
 * it, so only listening finds it.
 * @returns The file's path
 */
export function writeInvertedBassSample(): string {
  return writeWav("bass-take.wav", NOTES_HZ.length * BEAT_SECONDS, (t) => {
    const sample = bassAt(t);

    return [sample, -sample];
  });
}

/**
 * Swap the Set's empty Bass track for an audio track "Bass Recording" holding
 * the flipped-polarity take.
 * @param client - The MCP client
 * @param at - Where on the track the clip goes: "s0", or "[1|1]"
 * @returns The clip's path
 */
export async function addBassRecording(
  client: Client,
  at: string,
): Promise<string> {
  const path = at.startsWith("[") ? BASS_TRACK + at : `${BASS_TRACK}/${at}`;

  await call(client, TOOLS.delete, { type: "track", path: "t1" });
  await call(client, TOOLS.createTrack, {
    type: "audio",
    name: "Bass Recording",
  });
  // A default track preset can thin the bass or move the fader.
  await removeDevices(client, BASS_TRACK);
  await call(client, TOOLS.updateTrack, {
    path: BASS_TRACK,
    gainDb: 0,
    pan: 0,
  });
  await call(client, TOOLS.createClip, {
    path,
    sampleFile: writeInvertedBassSample(),
  });

  return path;
}

/**
 * A plucked bass line: six harmonics, each 1/n as loud, decaying through the
 * beat. Peaks near 0.5.
 * @param t - Time in seconds
 * @returns The sample
 */
export function bassAt(t: number): number {
  const beat = Math.floor(t / BEAT_SECONDS);
  const sinceOnset = t - beat * BEAT_SECONDS;
  const hz = NOTES_HZ[beat % NOTES_HZ.length] ?? 55;
  const envelope = Math.min(1, sinceOnset * 200) * Math.exp(-sinceOnset * 4);
  let sum = 0;

  for (let n = 1; n <= 6; n++) {
    sum += Math.sin(2 * Math.PI * hz * n * t) / n;
  }

  return 0.35 * envelope * sum;
}
