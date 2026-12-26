// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { aiffToWav } from "./aiff-to-wav.ts";
import { aiff, chunk, comm, ssnd } from "./aiff-test-helpers.ts";

/**
 * Convert, and check the WAV header against what it carries.
 * @param file - AIFF bytes
 * @returns The WAV's format fields and sample bytes
 */
function convert(file: Buffer): Record<string, unknown> {
  const wav = aiffToWav(file) as Buffer;
  const channels = wav.readUInt16LE(22);
  const sampleRate = wav.readUInt32LE(24);
  const bits = wav.readUInt16LE(34);
  const dataSize = wav.readUInt32LE(40);

  expect(wav.toString("latin1", 0, 4)).toBe("RIFF");
  expect(wav.readUInt32LE(4)).toBe(wav.length - 8);
  expect(wav.toString("latin1", 8, 16)).toBe("WAVEfmt ");
  expect(wav.readUInt32LE(16)).toBe(16);
  expect(wav.readUInt32LE(28)).toBe((sampleRate * channels * bits) / 8);
  expect(wav.readUInt16LE(32)).toBe((channels * bits) / 8);
  expect(wav.toString("latin1", 36, 40)).toBe("data");
  expect(wav).toHaveLength(44 + dataSize + (dataSize % 2));

  return {
    format: wav.readUInt16LE(20),
    channels,
    sampleRate,
    bits,
    samples: [...wav.subarray(44, 44 + dataSize)],
  };
}

const PCM_44100 = { format: 1, channels: 1, sampleRate: 44100 };

describe("aiffToWav", () => {
  it("repackages a real AIFC file, sample for sample", () => {
    const file = readFileSync("e2e/live-sets/samples/sample.aiff");
    const { samples, ...format } = convert(file);
    const start = file.indexOf("SSND") + 16;
    const original = Buffer.from(file.subarray(start, start + 24056 * 2));

    expect(format).toStrictEqual({
      format: 1,
      channels: 1,
      sampleRate: 22050,
      bits: 16,
    });
    expect(Buffer.from(samples as number[]).equals(original.swap16())).toBe(
      true,
    );
  });

  it.each([
    ["8-bit, now unsigned", 8, [0x80, 0x00, 0x7f], [0x00, 0x80, 0xff]],
    ["16-bit", 16, [1, 2, 3, 4], [2, 1, 4, 3]],
    ["24-bit", 24, [1, 2, 3, 4, 5, 6], [3, 2, 1, 6, 5, 4]],
    ["32-bit", 32, [1, 2, 3, 4, 5, 6, 7, 8], [4, 3, 2, 1, 8, 7, 6, 5]],
  ])("converts AIFF %s", (_name, bits, samples, expected) => {
    const frames = samples.length / (bits / 8);

    expect(
      convert(aiff("AIFF", comm({ bits, frames }), ssnd(samples))),
    ).toStrictEqual({ ...PCM_44100, bits, samples: expected });
  });

  it.each([
    ["NONE", 1, 16, [1, 2, 3, 4], [2, 1, 4, 3]],
    ["twos", 1, 16, [1, 2, 3, 4], [2, 1, 4, 3]],
    ["sowt", 1, 16, [1, 2, 3, 4], [1, 2, 3, 4]],
    ["sowt", 1, 24, [1, 2, 3, 4, 5, 6], [1, 2, 3, 4, 5, 6]],
    ["in24", 1, 24, [1, 2, 3, 4, 5, 6], [3, 2, 1, 6, 5, 4]],
    ["in32", 1, 32, [1, 2, 3, 4, 5, 6, 7, 8], [4, 3, 2, 1, 8, 7, 6, 5]],
    ["fl32", 3, 32, [1, 2, 3, 4, 5, 6, 7, 8], [4, 3, 2, 1, 8, 7, 6, 5]],
    ["fl64", 3, 64, [1, 2, 3, 4, 5, 6, 7, 8], [8, 7, 6, 5, 4, 3, 2, 1]],
    ["FL32", 3, 32, [1, 2, 3, 4, 5, 6, 7, 8], [4, 3, 2, 1, 8, 7, 6, 5]],
    ["FL64", 3, 64, [1, 2, 3, 4, 5, 6, 7, 8], [8, 7, 6, 5, 4, 3, 2, 1]],
  ])(
    "converts AIFC %s (format %i, %i-bit)",
    (compression, format, bits, samples, expected) => {
      const frames = samples.length / (bits / 8);

      expect(
        convert(
          aiff("AIFC", comm({ bits, frames, compression }), ssnd(samples)),
        ),
      ).toStrictEqual({ ...PCM_44100, format, bits, samples: expected });
    },
  );

  it("keeps stereo frames interleaved", () => {
    expect(
      convert(
        aiff("AIFF", comm({ channels: 2 }), ssnd([1, 2, 3, 4, 5, 6, 7, 8])),
      ),
    ).toStrictEqual({
      ...PCM_44100,
      channels: 2,
      bits: 16,
      samples: [2, 1, 4, 3, 6, 5, 8, 7],
    });
  });

  it("takes chunks in any order, skipping others and their padding", () => {
    expect(
      convert(
        aiff(
          "AIFF",
          chunk("NAME", Buffer.from("odd")),
          ssnd([1, 2, 3, 4]),
          chunk("ANNO", Buffer.from("x")),
          comm(),
        ),
      ).samples,
    ).toStrictEqual([2, 1, 4, 3]);
  });

  it("starts at the SSND offset and stops at the frame count", () => {
    expect(
      convert(aiff("AIFF", comm(), ssnd([1, 2, 3, 4, 9, 9], 4))).samples,
    ).toStrictEqual([2, 1, 4, 3]);
  });

  it("takes a last chunk with its padding byte missing", () => {
    const body = Buffer.concat([
      Buffer.from("AIFF"),
      comm({ bits: 8, frames: 1 }),
      ssnd([0]).subarray(0, -1),
    ]);
    const file = chunk("FORM", body).subarray(0, 8 + body.length);

    expect(convert(file).samples).toStrictEqual([0x80]);
  });

  it.each(["ima4", "ulaw", "able"])("leaves compressed %s alone", (type) => {
    expect(
      aiffToWav(aiff("AIFC", comm({ compression: type }), ssnd([1, 2, 3, 4]))),
    ).toBeNull();
  });

  const good = aiff("AIFF", comm(), ssnd([1, 2, 3, 4]));

  it.each([
    ["an empty file", Buffer.alloc(0)],
    ["another format", Buffer.from("RIFF\0\0\0\0WAVEfmt ")],
    ["another FORM type", aiff("8SVX", comm(), ssnd([1, 2, 3, 4]))],
    ["a truncated file", good.subarray(0, -2)],
    ["no COMM", aiff("AIFF", ssnd([1, 2, 3, 4]))],
    ["no SSND", aiff("AIFF", comm())],
    [
      "a short COMM",
      aiff("AIFF", chunk("COMM", Buffer.alloc(17)), ssnd([1, 2, 3, 4])),
    ],
    ["an AIFC COMM without a type", aiff("AIFC", comm(), ssnd([1, 2, 3, 4]))],
    [
      "a short SSND",
      aiff("AIFF", comm(), chunk("SSND", Buffer.from([0, 0, 0, 0]))),
    ],
    [
      "a chunk past the end",
      aiff("AIFF", comm(), ssnd([1, 2, 3, 4]), Buffer.from("ANNO\0\0\0\x09")),
    ],
    ["fewer samples than frames", aiff("AIFF", comm(), ssnd([1, 2]))],
    [
      "an SSND offset past its end",
      aiff("AIFF", comm(), chunk("SSND", Buffer.alloc(12, 0xff))),
    ],
    ["zero channels", aiff("AIFF", comm({ channels: 0 }), ssnd([1, 2, 3, 4]))],
    ["zero frames", aiff("AIFF", comm({ frames: 0 }), ssnd([1, 2, 3, 4]))],
    ["an odd bit depth", aiff("AIFF", comm({ bits: 12 }), ssnd([1, 2, 3, 4]))],
    [
      "a zero sample rate",
      aiff(
        "AIFF",
        comm({ rate: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }),
        ssnd([1, 2, 3, 4]),
      ),
    ],
    [
      "an infinite sample rate",
      aiff(
        "AIFF",
        comm({ rate: [0x7f, 0xff, 0x80, 0, 0, 0, 0, 0, 0, 0] }),
        ssnd([1, 2, 3, 4]),
      ),
    ],
    [
      "frames too wide for a WAV header",
      aiff(
        "AIFF",
        comm({ channels: 40_000, frames: 1 }),
        ssnd([...Buffer.alloc(80_000)]),
      ),
    ],
  ])("leaves %s alone", (_name, file) => {
    expect(aiffToWav(file)).toBeNull();
  });
});
