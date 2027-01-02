// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { abletonAiff, aiff, chunk, comm, ssnd } from "./aiff-test-helpers.ts";
import { type AifcFormat } from "./aiff-chunks.ts";
import { readAifcFormat } from "./read-aifc-format.ts";

async function check(
  file: Buffer,
): Promise<{ format: AifcFormat | null; read: number }> {
  let read = 0;
  const format = await readAifcFormat(async (position, length) => {
    const bytes = file.subarray(position, position + length);

    read += bytes.length;

    return bytes;
  });

  return { format, read };
}

describe("readAifcFormat", () => {
  it("reads the format and no further", async () => {
    const samples = { channels: 2, frames: 70_000, bitsPerSample: 24 };

    expect(
      await check(abletonAiff({ channels: 2, frames: 70_000, bits: 24 })),
    ).toStrictEqual({
      format: { ...samples, compression: "able" },
      read: 12 + 8 + 22,
    });
  });

  it("finds COMM after the samples without reading them", async () => {
    const file = aiff(
      "AIFC",
      ssnd([...Buffer.alloc(10_001)]),
      comm({ compression: "able" }),
    );

    // The FORM header, two chunk headers and COMM's fields.
    expect(await check(file)).toStrictEqual({
      format: expect.objectContaining({ compression: "able" }),
      read: 12 + 8 + 8 + 22,
    });
  });

  it("gives up on a file with too many chunks", async () => {
    const chunks = Array.from({ length: 1000 }, () =>
      chunk("ANNO", Buffer.alloc(0)),
    );

    expect(
      await check(aiff("AIFC", ...chunks, comm({ compression: "able" }))),
    ).toStrictEqual({ format: null, read: 12 + 8 * 100 });
  });

  it.each([
    ["an empty file", Buffer.alloc(0)],
    ["a WAV", Buffer.from("RIFF\0\0\0\0WAVEfmt ")],
    ["a plain AIFF", aiff("AIFF", comm(), ssnd([1, 2, 3, 4]))],
    ["no COMM", aiff("AIFC", ssnd([1, 2, 3, 4]))],
    ["a COMM without a type", aiff("AIFC", comm(), Buffer.from("able"))],
    ["a file cut off inside COMM", abletonAiff().subarray(0, 40)],
    ["a file cut off inside a chunk header", abletonAiff().subarray(0, 16)],
  ])("finds none in %s", async (_name, file) => {
    expect(await check(file)).toStrictEqual(
      expect.objectContaining({ format: null }),
    );
  });
});
