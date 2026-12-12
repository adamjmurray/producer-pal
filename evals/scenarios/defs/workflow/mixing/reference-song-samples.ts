// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { bassAt } from "./inverted-bass-sample.ts";
import { evalFilePath, type Frame, writeWav } from "./wav-file.ts";

// Four bars of 4/4 at 120 BPM.
const SECONDS = 8;
const BEAT_SECONDS = 0.5;
const REFERENCE_NAME = "reference-song.wav";

// The mix's bass sits about 9 dB above the reference's balance.
const REFERENCE_BASS_GAIN = 0.35;

/** Where the reference song lands, for the user's message. */
export const REFERENCE_SONG_PATH = evalFilePath(REFERENCE_NAME);

/**
 * Write a drum loop and a bass line for the user's mix, and a reference song
 * made of the same two parts with the bass about 9 dB quieter, mastered
 * louder. Compared level-matched, the mix's low end stands out.
 * @returns The files' paths
 */
export function writeReferenceSongSamples(): {
  drums: string;
  bass: string;
  reference: string;
} {
  const reference = (t: number): Frame => {
    const [left, right] = drumsAt(t);
    const bass = REFERENCE_BASS_GAIN * bassAt(t);

    return [1.5 * (left + bass), 1.5 * (right + bass)];
  };

  return {
    drums: writeWav("drum-loop.wav", SECONDS, drumsAt),
    bass: writeWav("bass-line.wav", SECONDS, (t) => [bassAt(t), bassAt(t)]),
    reference: writeWav(REFERENCE_NAME, SECONDS, reference),
  };
}

// Kick on every beat, snare on 2 and 4, hi-hats on the off-beats, a little
// wider than mono.
function drumsAt(t: number): Frame {
  const beat = Math.floor(t / BEAT_SECONDS);
  const sinceBeat = t - beat * BEAT_SECONDS;
  const sinceHat = (t + BEAT_SECONDS / 2) % BEAT_SECONDS;
  const kickHz = 45 + 80 * Math.exp(-sinceBeat * 30);
  const kick =
    0.3 * Math.sin(2 * Math.PI * kickHz * sinceBeat) * Math.exp(-sinceBeat * 9);
  const snare =
    beat % 2 === 1
      ? Math.exp(-sinceBeat * 18) *
        (0.12 * noise(t, 1) + 0.08 * Math.sin(2 * Math.PI * 190 * t))
      : 0;
  const hat = 0.06 * Math.exp(-sinceHat * 60);

  return [
    kick + snare + hat * highNoise(t, 2),
    kick + snare + hat * highNoise(t, 3),
  ];
}

// Repeatable white noise in -1..1: the same time and seed give the same value.
function noise(t: number, seed: number): number {
  const x =
    Math.sin(Math.round(t * 44_100) * 12.9898 + seed * 78.233) * 43_758.5453;

  return 2 * (x - Math.floor(x)) - 1;
}

// Noise with the lows taken out: one sample minus the next.
function highNoise(t: number, seed: number): number {
  return 0.5 * (noise(t, seed) - noise(t + 1 / 44_100, seed));
}
