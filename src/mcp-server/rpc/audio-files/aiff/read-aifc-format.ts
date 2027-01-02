// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import {
  AIFC_COMM_BYTES,
  type AifcFormat,
  AIFF_HEADER_BYTES,
  aiffForm,
  CHUNK_HEADER_BYTES,
  parseAifcComm,
  parseAiffChunk,
} from "./aiff-chunks.ts";

/** The compression type of Ableton's own encoding, which only Live decodes. */
export const ABLETON_COMPRESSION = "able";

/** Why a file in Ableton's encoding isn't sent. */
export const ABLETON_AIFF_PROBLEM =
  "Ableton's encrypted AIFF, which models can't read";

/** Real files hold a handful. This only bounds a broken one. */
const MAX_CHUNKS = 100;

/**
 * Find what an AIFF-C file says about its samples. Reads chunk headers, never
 * the samples.
 * @param read - Reads bytes at a position, fewer at the end of the file
 * @returns Its format, or null when the file is anything else or is cut off
 */
export async function readAifcFormat(
  read: (position: number, length: number) => Promise<Buffer>,
): Promise<AifcFormat | null> {
  if (aiffForm(await read(0, AIFF_HEADER_BYTES)) !== "AIFC") {
    return null;
  }

  let position = AIFF_HEADER_BYTES;

  for (let i = 0; i < MAX_CHUNKS; i++) {
    const header = await read(position, CHUNK_HEADER_BYTES);

    if (header.length < CHUNK_HEADER_BYTES) {
      return null;
    }

    const { id, start, size, next } = parseAiffChunk(header, position);

    if (id === "COMM") {
      const comm = await read(start, AIFC_COMM_BYTES);

      return Math.min(size, comm.length) < AIFC_COMM_BYTES
        ? null
        : parseAifcComm(comm);
    }

    position = next;
  }

  return null;
}
