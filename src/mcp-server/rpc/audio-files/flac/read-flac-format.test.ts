// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { flacHeader } from "./flac-test-helpers.ts";
import { type FlacFormat, readFlacFormat } from "./read-flac-format.ts";

async function check(file: Buffer): Promise<FlacFormat | null> {
  return await readFlacFormat(async (position, length) =>
    file.subarray(position, position + length),
  );
}

describe("readFlacFormat", () => {
  it("reads the packed fields", async () => {
    // 96000 = 0x17700, stereo = 1, 24 bits = 23, 0x123456789 frames.
    const header = Buffer.from(
      "664c6143" + // fLaC
        "80000022" + // last block, STREAMINFO, 34 bytes
        "10001000" + // block sizes
        "000000000000" + // frame sizes
        "17700371" + // 0001 0111 0111 0000 0000 | 001 | 1 0111 | 0001
        "23456789" +
        "00".repeat(16), // MD5
      "hex",
    );

    expect(await check(header)).toStrictEqual({
      sampleRate: 96_000,
      channels: 2,
      bitsPerSample: 24,
      frames: 0x1_2345_6789,
    });
  });

  it.each([
    { sampleRate: 44_100, channels: 1, bitsPerSample: 16, frames: 98_000 },
    { sampleRate: 655_350, channels: 8, bitsPerSample: 32, frames: 1 },
    { sampleRate: 8000, channels: 2, bitsPerSample: 4, frames: 2 ** 36 - 1 },
    { sampleRate: 48_000, channels: 6, bitsPerSample: 24, frames: 0 },
  ])("reads $channels channels of $bitsPerSample bits", async (format) => {
    const header = flacHeader({ ...format, bits: format.bitsPerSample });

    expect(await check(header)).toStrictEqual(format);
  });

  it("reads a real file", async () => {
    const file = readFileSync("e2e/live-sets/samples/drum-loop-1bar.flac");

    expect(await check(file)).toStrictEqual({
      sampleRate: 44_100,
      channels: 1,
      bitsPerSample: 16,
      frames: 98_000,
    });
  });

  it.each([
    ["an empty file", Buffer.alloc(0)],
    ["an ID3 tag first", flacHeader({ magic: "ID3\u0004" })],
    ["another block first", flacHeader({ blockType: 4 })],
    ["a STREAMINFO of the wrong size", flacHeader({ blockLength: 33 })],
    ["a file cut off inside STREAMINFO", flacHeader().subarray(0, 41)],
  ])("finds none in %s", async (_name, file) => {
    expect(await check(file)).toBeNull();
  });
});
