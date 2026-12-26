// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import {
  AIFC_COMM_BYTES,
  aifcCompression,
  AIFF_HEADER_BYTES,
  aiffForm,
  CHUNK_HEADER_BYTES,
  parseAiffChunk,
} from "./aiff-chunks.ts";
import { buildWav, WAV_FLOAT, WAV_PCM } from "../build-wav.ts";

interface Encoding {
  formatTag: number;
  bitDepths: number[];
  littleEndian?: boolean;
}

const BIG_ENDIAN_PCM: Encoding = {
  formatTag: WAV_PCM,
  bitDepths: [8, 16, 24, 32],
};

const FLOAT_32: Encoding = { formatTag: WAV_FLOAT, bitDepths: [32] };
const FLOAT_64: Encoding = { formatTag: WAV_FLOAT, bitDepths: [64] };

/** The uncompressed AIFC compression types. Some apps write float in capitals. */
const ENCODINGS = new Map<string, Encoding>([
  ["NONE", BIG_ENDIAN_PCM],
  ["twos", BIG_ENDIAN_PCM],
  ["sowt", { ...BIG_ENDIAN_PCM, littleEndian: true }],
  ["in24", { formatTag: WAV_PCM, bitDepths: [24] }],
  ["in32", { formatTag: WAV_PCM, bitDepths: [32] }],
  ["fl32", FLOAT_32],
  ["FL32", FLOAT_32],
  ["fl64", FLOAT_64],
  ["FL64", FLOAT_64],
]);

/**
 * Repackage an uncompressed AIFF as WAV: same samples, other chunks dropped.
 * The result is never larger than the AIFF.
 * @param file - The bytes of any file
 * @returns The WAV, or null when the file isn't an uncompressed AIFF, or
 * anything about it is off
 */
export function aiffToWav(file: Buffer): Buffer | null {
  const form = aiffForm(file);

  if (form == null) {
    return null;
  }

  const chunks = readChunks(file);
  const comm = chunks?.get("COMM");
  const ssnd = chunks?.get("SSND");

  if (
    comm == null ||
    ssnd == null ||
    comm.length < (form === "AIFC" ? AIFC_COMM_BYTES : 18) ||
    ssnd.length < 8
  ) {
    return null;
  }

  const encoding = ENCODINGS.get(
    form === "AIFC" ? aifcCompression(comm) : "NONE",
  );
  const channels = comm.readUInt16BE(0);
  const bitsPerSample = comm.readUInt16BE(6);
  const sampleRate = Math.round(readExtendedFloat(comm.subarray(8, 18)));

  if (encoding?.bitDepths.includes(bitsPerSample) !== true) {
    return null;
  }

  const frameSize = (channels * bitsPerSample) / 8;
  const size = comm.readUInt32BE(2) * frameSize;
  const start = 8 + ssnd.readUInt32BE(0);

  // The upper limits are what the WAV header's fields can hold.
  const valid =
    size > 0 &&
    start + size <= ssnd.length &&
    frameSize <= 0xffff &&
    sampleRate >= 1 &&
    sampleRate * frameSize <= 0xffffffff;

  if (!valid) {
    return null;
  }

  return buildWav(
    { formatTag: encoding.formatTag, channels, sampleRate, bitsPerSample },
    toWavSamples(
      ssnd.subarray(start, start + size),
      bitsPerSample,
      encoding.littleEndian,
    ),
  );
}

/**
 * @param compression - An AIFC compression type
 * @returns Whether it is one that {@link aiffToWav} converts
 */
export function isUncompressedAifc(compression: string): boolean {
  return ENCODINGS.has(compression);
}

/**
 * @param file - AIFF bytes
 * @returns Each chunk's body by ID, or null when a size runs past the end
 */
function readChunks(file: Buffer): Map<string, Buffer> | null {
  const chunks = new Map<string, Buffer>();
  const end = 8 + file.readUInt32BE(4);

  if (end > file.length) {
    return null;
  }

  let position = AIFF_HEADER_BYTES;

  while (position + CHUNK_HEADER_BYTES <= end) {
    const { id, start, size, next } = parseAiffChunk(
      file.subarray(position),
      position,
    );

    if (start + size > end) {
      return null;
    }

    chunks.set(id, file.subarray(start, start + size));
    position = next;
  }

  return chunks;
}

/**
 * @param bytes - An 80-bit big-endian extended float
 * @returns Its value; a negative one reads as huge or infinite
 */
function readExtendedFloat(bytes: Buffer): number {
  const exponent = bytes.readUInt16BE(0) - 16383;

  return (
    bytes.readUInt32BE(2) * 2 ** (exponent - 31) +
    bytes.readUInt32BE(6) * 2 ** (exponent - 63)
  );
}

/**
 * @param source - AIFF samples, left unchanged
 * @param bits - Bits per sample
 * @param littleEndian - Whether the bytes are already in WAV's order
 * @returns The samples as WAV stores them
 */
function toWavSamples(
  source: Buffer,
  bits: number,
  littleEndian = false,
): Buffer {
  const samples = Buffer.from(source);

  if (bits === 8) {
    // AIFF's 8-bit samples are signed, WAV's are unsigned.
    return samples.map((byte) => byte ^ 0x80) as Buffer;
  }

  if (littleEndian) {
    return samples;
  }

  switch (bits) {
    case 16:
      return samples.swap16();
    case 24:
      return swap24(samples);
    case 32:
      return samples.swap32();
    default:
      return samples.swap64();
  }
}

/**
 * @param samples - 24-bit samples, changed in place
 * @returns The same buffer, with each sample's bytes reversed
 */
function swap24(samples: Buffer): Buffer {
  for (let i = 0; i < samples.length; i += 3) {
    const first = samples[i] as number;

    samples[i] = samples[i + 2] as number;
    samples[i + 2] = first;
  }

  return samples;
}
