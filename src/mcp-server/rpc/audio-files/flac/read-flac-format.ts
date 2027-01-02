// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/** `fLaC`, then the header of the first metadata block. */
const STREAMINFO_START = 8;

const STREAMINFO_BYTES = 34;

/** Where the fields read here start: after the block and frame sizes. */
const FIELDS_START = STREAMINFO_START + 10;

/** What a FLAC's STREAMINFO block says about its samples. */
export interface FlacFormat {
  sampleRate: number;
  channels: number;
  /** Samples per channel. 0 when the encoder didn't know */
  frames: number;
  bitsPerSample: number;
}

/**
 * Find what a FLAC says about its samples. Reads the start of the file only.
 * @param read - Reads bytes at a position, fewer at the end of the file
 * @returns Its format, or null when it doesn't start the way a FLAC must
 */
export async function readFlacFormat(
  read: (position: number, length: number) => Promise<Buffer>,
): Promise<FlacFormat | null> {
  const length = STREAMINFO_START + STREAMINFO_BYTES;
  const header = await read(0, length);

  if (
    header.length < length ||
    header.toString("latin1", 0, 4) !== "fLaC" ||
    // The top bit only says whether this is the last metadata block.
    (header.readUInt8(4) & 0x7f) !== 0 ||
    header.readUIntBE(5, 3) !== STREAMINFO_BYTES
  ) {
    return null;
  }

  // 20 bits of sample rate, 3 of channels, 5 of sample size, 36 of length.
  const packed = header.readUInt32BE(FIELDS_START);

  return {
    sampleRate: packed >>> 12,
    channels: ((packed >>> 9) & 0x7) + 1,
    bitsPerSample: ((packed >>> 4) & 0x1f) + 1,
    frames: (packed & 0xf) * 2 ** 32 + header.readUInt32BE(FIELDS_START + 4),
  };
}
