// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { writeWav } from "./wav-file.ts";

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
