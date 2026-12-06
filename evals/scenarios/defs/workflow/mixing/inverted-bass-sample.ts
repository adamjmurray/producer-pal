// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const RATE = 44_100;

// Two bars of 4/4 at 120 BPM (the eval Sets' tempo), one note per beat.
const BEAT_SECONDS = 0.5;
const NOTES_HZ = [55, 55, 65.41, 55, 43.65, 43.65, 49, 49];

/**
 * Write a two-bar bass line whose right channel is the left one upside down,
 * as a recording with one side wired backwards. Nothing in Live's devices shows
 * it, so only listening finds it. Live has to read the file, so the eval runs
 * on Live's machine.
 * @returns The file's path
 */
export function writeInvertedBassSample(): string {
  const dir = join(tmpdir(), "producer-pal-evals");
  // A neutral name: the clip takes it, and a model reads it.
  const path = join(dir, "bass-take.wav");
  const frames = Math.round(NOTES_HZ.length * BEAT_SECONDS * RATE);
  const data = Buffer.alloc(frames * 4);

  for (let i = 0; i < frames; i++) {
    const sample = Math.round(bassAt(i / RATE) * 32_767);

    data.writeInt16LE(sample, i * 4);
    data.writeInt16LE(-sample, i * 4 + 2);
  }

  mkdirSync(dir, { recursive: true });
  writeFileSync(path, Buffer.concat([wavHeader(data.length), data]));

  return path;
}

// A plucked note: six harmonics, each 1/n as loud, decaying through the beat.
function bassAt(t: number): number {
  const beat = Math.floor(t / BEAT_SECONDS);
  const sinceOnset = t - beat * BEAT_SECONDS;
  const hz = NOTES_HZ[beat] ?? 55;
  const envelope = Math.min(1, sinceOnset * 200) * Math.exp(-sinceOnset * 4);
  let sum = 0;

  for (let n = 1; n <= 6; n++) {
    sum += Math.sin(2 * Math.PI * hz * n * t) / n;
  }

  return 0.35 * envelope * sum;
}

// 16-bit stereo PCM.
function wavHeader(dataBytes: number): Buffer {
  const header = Buffer.alloc(44);

  header.write("RIFF", 0);
  header.writeUInt32LE(36 + dataBytes, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(2, 22);
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * 4, 28);
  header.writeUInt16LE(4, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(dataBytes, 40);

  return header;
}
