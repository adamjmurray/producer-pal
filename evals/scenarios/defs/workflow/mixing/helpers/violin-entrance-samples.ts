// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type Client } from "@modelcontextprotocol/sdk/client/index.js";
import { TOOLS } from "#evals/shared/tool-names.ts";
import { setupCall as call } from "../analyzer-checks.ts";
import { removeDevices } from "./measured-take.ts";
import { type Frame, writeWav } from "./wav-file.ts";

// The four recordings land after the Set's four MIDI tracks and the Producer
// Pal track.
export const CLARINET = "t5";
export const CELLO = "t6";
export const VIOLINS_2 = "t7";
export const VIOLINS_1 = "t8";

/** Every track with an analyzer: the four recordings and the main track. */
export const ANALYZER_TRACKS = [CLARINET, CELLO, VIOLINS_2, VIOLINS_1, "mt"];

// 4/4 at 120 BPM, the eval Sets' tempo.
const BAR_SECONDS = 2;

// Bars 5-8.
const ENTRANCE = "[5|1]";

interface Part {
  name: string;
  path: string;
  file: string;
  bars: number;
  at: string;
  pan?: number;
  sampleAt: (t: number) => number;
}

// Violins I is the quietest part by its own loudness, yet most of the mix's
// 4-6 kHz, and nearly all of the left side's.
const PARTS: Part[] = [
  {
    name: "Clarinet",
    path: CLARINET,
    file: "clarinet-take.wav",
    bars: 8,
    at: "[1|1]",
    sampleAt: (t) => 0.2 * tone(t, 233.08, [1, 0, 1 / 3, 0, 1 / 5, 0, 1 / 7]),
  },
  {
    name: "Cello",
    path: CELLO,
    file: "cello-take.wav",
    bars: 8,
    at: "[1|1]",
    sampleAt: (t) => 0.12 * tone(t, 98, [1, 1 / 2, 1 / 3, 1 / 4, 1 / 5]),
  },
  {
    name: "Violins II",
    path: VIOLINS_2,
    file: "violins-2-take.wav",
    bars: 8,
    at: "[1|1]",
    pan: 0.3,
    // A little air at 4.4 and 5.3 kHz, so the band isn't empty before bar 5.
    sampleAt: (t) =>
      0.08 *
      tone(t, 440, [1, 1 / 4, 1 / 9, 1 / 16, 0, 0, 0, 0, 0, 0.12, 0, 0.12]),
  },
  {
    name: "Violins I",
    path: VIOLINS_1,
    file: "violins-1-take.wav",
    bars: 4,
    at: ENTRANCE,
    pan: -0.45,
    // Harmonics 4 and 5 sit at 4.7 and 5.9 kHz.
    sampleAt: (t) => 0.02 * tone(t, 1174.66, [1, 0.8, 0.7, 0.9, 0.7]),
  },
];

/**
 * Add an eight-bar arrangement of four recordings, each with a PPal Analyzer,
 * plus one on the main track. Violins I enters at bar 5, panned left.
 * @param client - The MCP client
 */
export async function addViolinEntrance(client: Client): Promise<void> {
  for (const part of PARTS) {
    const seconds = part.bars * BAR_SECONDS;
    const file = writeWav(part.file, seconds, (t) =>
      both(fade(t, seconds) * part.sampleAt(t)),
    );

    await call(client, TOOLS.createTrack, { type: "audio", name: part.name });
    await removeDevices(client, part.path);
    await call(client, TOOLS.createClip, {
      path: part.path + part.at,
      sampleFile: file,
      warping: false,
    });

    // A default track preset can set the fader, so set it here.
    await call(client, TOOLS.updateTrack, {
      path: part.path,
      gainDb: 0,
      pan: part.pan ?? 0,
    });
  }

  for (const track of ANALYZER_TRACKS) {
    await call(client, TOOLS.createDevice, {
      deviceName: "PPal Analyzer",
      path: `${track}/d+`,
    });
  }
}

function both(sample: number): Frame {
  return [sample, sample];
}

// 20 ms in and out, so a clip's edges don't click.
function fade(t: number, seconds: number): number {
  return Math.min(1, t * 50, (seconds - t) * 50);
}

/**
 * A sustained note.
 * @param t - Time in seconds
 * @param hz - The fundamental
 * @param harmonics - Each harmonic's level, the fundamental first
 * @returns The sample
 */
function tone(t: number, hz: number, harmonics: number[]): number {
  let sum = 0;

  for (const [index, level] of harmonics.entries()) {
    sum += level * Math.sin(2 * Math.PI * hz * (index + 1) * t);
  }

  return sum;
}
