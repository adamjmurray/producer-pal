// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/** 44100 as an 80-bit extended float. */
const RATE_44100 = [0x40, 0x0e, 0xac, 0x44, 0, 0, 0, 0, 0, 0];

interface CommOptions {
  channels?: number;
  frames?: number;
  bits?: number;
  rate?: number[];
  compression?: string;
}

/**
 * @param id - Four-character chunk ID
 * @param body - The chunk's contents
 * @returns The chunk, padded to an even length
 */
export function chunk(id: string, body: Buffer): Buffer {
  const header = Buffer.alloc(8);

  header.write(id, "latin1");
  header.writeUInt32BE(body.length, 4);

  return Buffer.concat([header, body, Buffer.alloc(body.length % 2)]);
}

/**
 * @param options - What the file says about its samples
 * @returns A COMM chunk; with a compression type, the longer AIFC kind
 */
export function comm({
  channels = 1,
  frames = 2,
  bits = 16,
  rate = RATE_44100,
  compression,
}: CommOptions = {}): Buffer {
  const body = Buffer.alloc(18);

  body.writeUInt16BE(channels, 0);
  body.writeUInt32BE(frames, 2);
  body.writeUInt16BE(bits, 6);
  body.set(rate, 8);

  // An AIFC COMM ends with the type and its name, here an empty one.
  return chunk(
    "COMM",
    compression == null
      ? body
      : Buffer.concat([body, Buffer.from(`${compression}\0\0`, "latin1")]),
  );
}

/**
 * @param samples - Sample bytes
 * @param offset - Filler bytes before them
 * @returns An SSND chunk
 */
export function ssnd(samples: number[], offset = 0): Buffer {
  const header = Buffer.alloc(8 + offset, 0xee);

  header.writeUInt32BE(offset, 0);
  header.writeUInt32BE(0, 4);

  return chunk("SSND", Buffer.concat([header, Buffer.from(samples)]));
}

/**
 * @param form - "AIFF" or "AIFC"
 * @param chunks - The file's chunks, in order
 * @returns The file's bytes
 */
export function aiff(form: string, ...chunks: Buffer[]): Buffer {
  return chunk("FORM", Buffer.concat([Buffer.from(form, "latin1"), ...chunks]));
}

/**
 * @param options - What the file says about its samples
 * @returns A minimal file in Ableton's own encoding
 */
export function abletonAiff(options: CommOptions = {}): Buffer {
  return aiff(
    "AIFC",
    comm({ ...options, compression: "able" }),
    ssnd([1, 2, 3, 4]),
  );
}
