// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { type Frame, writeWav } from "./wav-file.ts";

// Two bars at 120 BPM.
const SECONDS = 4;

/**
 * Write two sustained parts that measure one way and sound the other: the dark
 * one has the higher peak and the more energy, the bright one sounds about
 * 3 LU louder, since hearing is keenest at 2-5 kHz.
 * @returns The files' paths
 */
export function writeLoudnessSamples(): { dark: string; bright: string } {
  return {
    dark: writeWav("bassoon-take.wav", SECONDS, (t) => both(darkAt(t))),
    bright: writeWav("violins-take.wav", SECONDS, (t) => both(brightAt(t))),
  };
}

function both(sample: number): Frame {
  return [sample, sample];
}

// A low A with soft overtones. Peaks near -11 dBFS.
function darkAt(t: number): number {
  let sum = 0;

  for (let n = 1; n <= 4; n++) {
    sum += Math.sin(2 * Math.PI * 55 * n * t) / (n * n);
  }

  return 0.22 * sum;
}

// A high F with one overtone. Peaks near -15 dBFS.
function brightAt(t: number): number {
  const hz = 2793.83;

  return (
    0.14 *
    (Math.sin(2 * Math.PI * hz * t) + 0.3 * Math.sin(2 * Math.PI * 2 * hz * t))
  );
}
