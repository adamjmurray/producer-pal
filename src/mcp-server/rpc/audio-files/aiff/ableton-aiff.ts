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

/** Why a file in Ableton's encoding isn't sent. */
export const ABLETON_AIFF_PROBLEM =
  "Ableton's compressed AIFF, which models can't read";

/** Real files hold a handful. This only bounds a broken one. */
const MAX_CHUNKS = 100;

/**
 * Whether a file is AIFF in Ableton's own encoding, which only Live decodes.
 * Reads chunk headers, never the samples.
 * @param read - Reads bytes at a position, fewer at the end of the file
 * @returns True when it is
 */
export async function isAbletonAiff(
  read: (position: number, length: number) => Promise<Buffer>,
): Promise<boolean> {
  if (aiffForm(await read(0, AIFF_HEADER_BYTES)) !== "AIFC") {
    return false;
  }

  let position = AIFF_HEADER_BYTES;

  for (let i = 0; i < MAX_CHUNKS; i++) {
    const header = await read(position, CHUNK_HEADER_BYTES);

    if (header.length < CHUNK_HEADER_BYTES) {
      return false;
    }

    const { id, start, size, next } = parseAiffChunk(header, position);

    if (id === "COMM") {
      return (
        size >= AIFC_COMM_BYTES &&
        aifcCompression(await read(start, AIFC_COMM_BYTES)) === "able"
      );
    }

    position = next;
  }

  return false;
}
