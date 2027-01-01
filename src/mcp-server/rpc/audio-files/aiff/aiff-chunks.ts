// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/** Where the first chunk starts. */
export const AIFF_HEADER_BYTES = 12;

export const CHUNK_HEADER_BYTES = 8;

/** The size of an AIFC COMM chunk up to and including its compression type. */
export const AIFC_COMM_BYTES = 22;

export interface AiffChunk {
  id: string;
  /** Where its body starts in the file. */
  start: number;
  size: number;
  /** Where the next chunk starts. */
  next: number;
}

/** What a COMM chunk says about the samples. */
export interface AiffFormat {
  channels: number;
  frames: number;
  bitsPerSample: number;
}

export interface AifcFormat extends AiffFormat {
  compression: string;
}

/**
 * @param header - The start of any file
 * @returns Which kind of AIFF it is, or null when it isn't one
 */
export function aiffForm(header: Buffer): "AIFF" | "AIFC" | null {
  const form = header.toString("latin1", 8, AIFF_HEADER_BYTES);

  return header.toString("latin1", 0, 4) === "FORM" &&
    (form === "AIFF" || form === "AIFC")
    ? form
    : null;
}

/**
 * @param header - A chunk's 8 header bytes
 * @param position - Where they are in the file
 * @returns What they say
 */
export function parseAiffChunk(header: Buffer, position: number): AiffChunk {
  const start = position + CHUNK_HEADER_BYTES;
  const size = header.readUInt32BE(4);

  return {
    id: header.toString("latin1", 0, 4),
    start,
    size,
    // Chunks are padded to an even length, which their size leaves out.
    next: start + size + (size % 2),
  };
}

/**
 * @param comm - A COMM chunk's body, AIFF or AIFC
 * @returns The fields both kinds have
 */
export function parseAiffComm(comm: Buffer): AiffFormat {
  return {
    channels: comm.readUInt16BE(0),
    frames: comm.readUInt32BE(2),
    bitsPerSample: comm.readUInt16BE(6),
  };
}

/**
 * @param comm - An AIFC COMM chunk's body
 * @returns Its fields, with the compression type
 */
export function parseAifcComm(comm: Buffer): AifcFormat {
  return {
    ...parseAiffComm(comm),
    compression: comm.toString("latin1", 18, AIFC_COMM_BYTES),
  };
}
