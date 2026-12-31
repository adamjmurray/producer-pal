// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

export const WAV_PCM = 1;
export const WAV_FLOAT = 3;

export interface WavFormat {
  /** WAV_PCM or WAV_FLOAT. */
  formatTag: number;
  channels: number;
  sampleRate: number;
  bitsPerSample: number;
}

/**
 * @param format - What the samples are
 * @param samples - Interleaved, little-endian samples
 * @returns A whole WAV file
 */
export function buildWav(format: WavFormat, samples: Buffer): Buffer {
  const { formatTag, channels, sampleRate, bitsPerSample } = format;
  const frameSize = (channels * bitsPerSample) / 8;
  const padding = samples.length % 2;
  const header = Buffer.alloc(44);

  header.write("RIFF", 0);
  header.writeUInt32LE(36 + samples.length + padding, 4);
  header.write("WAVE", 8);

  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16); // Chunk size
  header.writeUInt16LE(formatTag, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * frameSize, 28); // Bytes per second
  header.writeUInt16LE(frameSize, 32);
  header.writeUInt16LE(bitsPerSample, 34);

  header.write("data", 36);
  header.writeUInt32LE(samples.length, 40);

  return Buffer.concat([header, samples, Buffer.alloc(padding)]);
}
