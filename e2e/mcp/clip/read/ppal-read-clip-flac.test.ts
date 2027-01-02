// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * E2E test for sample-audio on a FLAC, which Max decodes and Producer Pal sends
 * as WAV.
 *
 * Run with: npm run e2e:mcp -- ppal-read-clip-flac
 */
import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import {
  DRUM_LOOP_FILE,
  DRUM_LOOP_FLAC_FILE,
  LIVE_12_3,
} from "../../e2e-test-set.ts";
import { setupMcpTestContext } from "../../mcp-test-helpers.ts";
import {
  createSampleClip,
  expectOneWav,
  readSampleAudio,
} from "./sample-audio-test-helpers.ts";

describe("sample-audio on a FLAC", () => {
  const ctx = setupMcpTestContext();

  it("attaches it as WAV, with the same samples", async () => {
    const path = await createSampleClip(ctx.client!, DRUM_LOOP_FLAC_FILE);
    const wav = expectOneWav(await readSampleAudio(path));
    const source = await readFile(DRUM_LOOP_FILE);

    expect(wavFormat(wav)).toStrictEqual(wavFormat(source));

    const samples = wavChunk(wav, "data");
    const sourceSamples = wavChunk(source, "data");

    expect(samples).toHaveLength(sourceSamples.length);
    // On Live 12.3 some samples come out 1 too low, which can't be heard.
    expect(largestDifference(samples, sourceSamples)).toBeLessThanOrEqual(
      LIVE_12_3 ? 1 : 0,
    );
  });
});

/**
 * @param a - 16-bit samples
 * @param b - As many 16-bit samples
 * @returns The most any sample differs by
 */
function largestDifference(a: Buffer, b: Buffer): number {
  let largest = 0;

  for (let position = 0; position + 1 < b.length; position += 2) {
    const difference = a.readInt16LE(position) - b.readInt16LE(position);

    largest = Math.max(largest, Math.abs(difference));
  }

  return largest;
}

/**
 * @param wav - A whole WAV file
 * @returns What its header says about its samples
 */
function wavFormat(wav: Buffer): object {
  const format = wavChunk(wav, "fmt ");

  return {
    channels: format.readUInt16LE(2),
    sampleRate: format.readUInt32LE(4),
    bitsPerSample: format.readUInt16LE(14),
  };
}

/**
 * @param wav - A whole WAV file
 * @param id - The chunk to find
 * @returns Its body
 */
function wavChunk(wav: Buffer, id: string): Buffer {
  let position = 12;

  while (position + 8 <= wav.length) {
    const start = position + 8;
    const size = wav.readUInt32LE(position + 4);

    if (wav.toString("latin1", position, position + 4) === id) {
      return wav.subarray(start, start + size);
    }

    // Chunks are padded to an even length, which their size leaves out.
    position = start + size + (size % 2);
  }

  throw new Error(`No "${id}" chunk`);
}
