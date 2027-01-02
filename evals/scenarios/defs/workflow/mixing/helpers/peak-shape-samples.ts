// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type Client } from "@modelcontextprotocol/sdk/client/index.js";
import { addMeasuredTake, type Take } from "./measured-take.ts";

// The two recordings land after the Set's four MIDI tracks and the Producer
// Pal track.
export const SPIKY = "t5";
export const SUSTAINED = "t6";

// Eight bars of 4/4 at 120 BPM, the eval Sets' tempo.
export const SECONDS = 16;
const BEAT_SECONDS = 0.5;

// The analyzer measures in slices of about 100 ms that start on each beat, so a
// hit right on the beat could straddle two of them.
const HIT_DELAY = 0.03;

// The names say nothing about the sound: the model has to measure it.
const TAKES: Take[] = [
  { name: "Take 1", path: SPIKY, file: "take-1.wav", sampleAt: spikyAt },
  {
    name: "Take 2",
    path: SUSTAINED,
    file: "take-2.wav",
    sampleAt: sustainedAt,
  },
];

/**
 * Add two eight-bar recordings to the arrangement, each with a PPal Analyzer.
 * Both peak near -2 dBFS; one's peaks are brief spikes, the other's sustained.
 * @param client - The MCP client
 */
export async function addPeakShapeTakes(client: Client): Promise<void> {
  for (const take of TAKES) {
    await addMeasuredTake(client, take, SECONDS);
  }
}

/**
 * A knock on every beat, at its peak after 0.8 ms and 20 dB down after 4 ms,
 * over a quiet, longer tail. Meant to read `spike` 21. A longer knock reads
 * lower: `spike` averages the level over 100 ms.
 * @param t - Time in seconds
 * @returns The sample
 */
export function spikyAt(t: number): number {
  const since = (t % BEAT_SECONDS) - HIT_DELAY;

  if (since < 0) {
    return 0;
  }

  const rise = 0.0008;
  const knock =
    0.79 *
    (since / rise) *
    Math.exp(1 - since / rise) *
    Math.cos(2 * Math.PI * 400 * (since - rise));
  const tail =
    0.01 * Math.exp(-since / 0.08) * Math.sin(2 * Math.PI * 400 * since);

  return knock + tail;
}

/**
 * A held low A that swells by 6 dB every two bars. Meant to read `spike` 6.
 * @param t - Time in seconds
 * @returns The sample
 */
export function sustainedAt(t: number): number {
  const swell = 0.75 - 0.25 * Math.cos((2 * Math.PI * t) / 4);
  const phase = 2 * Math.PI * 110 * t;
  // 20 ms in and out, so the clip's edges don't click.
  const fade = Math.min(1, t * 50, (SECONDS - t) * 50);

  return (
    0.58 *
    fade *
    swell *
    (Math.sin(phase) + Math.sin(2 * phase) / 2 + Math.sin(3 * phase) / 4)
  );
}
