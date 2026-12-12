// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const RATE = 44_100;

/** One stereo frame, each side in -1..1. */
export type Frame = [left: number, right: number];

/**
 * Write a 16-bit stereo WAV into the evals' temp folder. Live has to read the
 * file, so evals that use one run on Live's machine.
 * @param name - File name; a clip takes it, and a model reads it, so keep it neutral
 * @param seconds - Length
 * @param frameAt - The frame at a time in seconds
 * @returns The file's path
 */
export function writeWav(
  name: string,
  seconds: number,
  frameAt: (t: number) => Frame,
): string {
  const path = evalFilePath(name);
  const frames = Math.round(seconds * RATE);
  const data = Buffer.alloc(frames * 4);

  for (let i = 0; i < frames; i++) {
    const [left, right] = frameAt(i / RATE);

    data.writeInt16LE(toInt16(left), i * 4);
    data.writeInt16LE(toInt16(right), i * 4 + 2);
  }

  mkdirSync(join(tmpdir(), EVAL_DIR), { recursive: true });
  writeFileSync(path, Buffer.concat([wavHeader(data.length), data]));

  return path;
}

/**
 * Where writeWav puts a file, known before it's written.
 * @param name - File name
 * @returns The file's path
 */
export function evalFilePath(name: string): string {
  return join(tmpdir(), EVAL_DIR, name);
}

const EVAL_DIR = "producer-pal-evals";

function toInt16(value: number): number {
  return Math.round(Math.max(-1, Math.min(1, value)) * 32_767);
}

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
