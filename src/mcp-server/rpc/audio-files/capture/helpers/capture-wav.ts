// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { WAV_FLOAT } from "../../build-wav.ts";

const floatGuid = Buffer.from("0300000000001000800000aa00389b71", "hex");

/**
 * @param raw - Max recording or a cached stereo take
 * @param channels - Expected channel count
 * @returns Interleaved float32 samples and native rate
 */
export function readCaptureWav(
  raw: Buffer,
  channels: number,
): { samples: Float32Array; sampleRate: number } {
  const { format, data } = wavChunks(raw);
  const sampleRate = format.readUInt32LE(4);
  const stride = channels * 4;
  const tag = format.readUInt16LE(0);
  const extensible =
    tag === 0xfffe &&
    format.length >= 40 &&
    format.subarray(24, 40).equals(floatGuid);

  if (
    (tag !== WAV_FLOAT && !extensible) ||
    format.readUInt16LE(2) !== channels ||
    format.readUInt16LE(12) !== stride ||
    format.readUInt16LE(14) !== 32 ||
    data.length % stride !== 0 ||
    sampleRate < 8000 ||
    sampleRate > 384000
  ) {
    throw new Error(
      `Expected complete ${channels}-channel float32 WAV frames at a valid sample rate`,
    );
  }

  // WAV chunks align to two bytes. Float32Array needs four.
  const samples =
    data.byteOffset % 4 === 0
      ? new Float32Array(data.buffer, data.byteOffset, data.length / 4)
      : new Float32Array(Uint8Array.from(data).buffer);

  for (let i = 0; i < samples.length; i++) {
    if (!Number.isFinite(samples[i])) {
      throw new Error("Non-finite audio sample");
    }
  }

  return { samples, sampleRate };
}

function wavChunks(raw: Buffer) {
  if (
    raw.toString("latin1", 0, 4) !== "RIFF" ||
    raw.toString("latin1", 8, 12) !== "WAVE" ||
    raw.readUInt32LE(4) !== raw.length - 8
  ) {
    throw new Error("Expected a complete RIFF WAV");
  }

  let format: Buffer | undefined;
  let data: Buffer | undefined;

  for (let pos = 12; pos < raw.length;) {
    const start = pos + 8;

    if (start > raw.length) {
      throw new Error("Truncated WAV header");
    }

    const id = raw.toString("latin1", pos, pos + 4);
    const size = raw.readUInt32LE(pos + 4);

    pos = start + size + (size % 2);

    if (pos > raw.length) {
      throw new Error("Truncated WAV chunk");
    }

    if (id === "fmt ") {
      format = raw.subarray(start, start + size);
    }

    if (id === "data") {
      data = raw.subarray(start, start + size);
    }
  }

  if (format == null || format.length < 16 || !data?.length) {
    throw new Error("Missing WAV format or audio");
  }

  return { format, data };
}
