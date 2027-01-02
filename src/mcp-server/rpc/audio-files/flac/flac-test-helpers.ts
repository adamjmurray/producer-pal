// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

interface FlacHeaderOptions {
  magic?: string;
  /** First byte of the block header: the last-block bit, then the type */
  blockType?: number;
  blockLength?: number;
  sampleRate?: number;
  channels?: number;
  bits?: number;
  frames?: number;
}

/**
 * @param options - What to change from a mono 16-bit FLAC of 1000 frames
 * @returns The start of a FLAC, up to the end of its STREAMINFO block
 */
export function flacHeader({
  magic = "fLaC",
  blockType = 0,
  blockLength = 34,
  sampleRate = 44_100,
  channels = 1,
  bits = 16,
  frames = 1000,
}: FlacHeaderOptions = {}): Buffer {
  const header = Buffer.alloc(42);
  const packed =
    (BigInt(sampleRate) << 44n) |
    (BigInt(channels - 1) << 41n) |
    (BigInt(bits - 1) << 36n) |
    BigInt(frames);

  header.write(magic, 0, "latin1");
  header.writeUInt8(blockType, 4);
  header.writeUIntBE(blockLength, 5, 3);
  header.writeUInt16BE(4096, 8);
  header.writeUInt16BE(4096, 10);
  header.writeBigUInt64BE(packed, 18);

  return header;
}
