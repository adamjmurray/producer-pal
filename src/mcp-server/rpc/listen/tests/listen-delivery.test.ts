// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from "vitest";
import {
  SAMPLE_AUDIO_LIMIT_BYTES,
  SAMPLE_AUDIO_READ_TIMEOUT_MS,
} from "#src/shared/max/contracts/sample-audio-contract.ts";
import { buildWav, WAV_FLOAT } from "../../audio-files/build-wav.ts";
import { listenDelivery } from "../listen-delivery.ts";
import { type Take } from "../listen-types.ts";

const metadata = { sessionId: "session", passes: 1 };

function take(captureId: string, value = 0.25, frames = 480): Take {
  const data = new Float32Array(frames * 2).fill(value);
  const sampleRate = 48000;

  return {
    info: { captureId, sampleRate, frames } as Take["info"],
    wav: buildWav(
      { channels: 2, sampleRate, bitsPerSample: 32, formatTag: WAV_FLOAT },
      Buffer.from(data.buffer),
    ),
  };
}

describe("listenDelivery", () => {
  it("returns text before the default 24 kHz preview, with no audio in the text", () => {
    const source = take("one");
    const { content } = listenDelivery(
      [source],
      { start: "1|1", length: "1bar" },
      metadata,
    );

    expect(content).toHaveLength(2);
    expect(content[0]?.type).toBe("text");
    expect(JSON.parse(content[0]!.text)).toStrictEqual({
      ...metadata,
      ...source.info,
      audioFrames: 240,
      audioSampleRate: 24000,
    });
    expect(content[1]).toStrictEqual({
      type: "audio",
      mimeType: "audio/wav",
      data: expect.any(String),
    });
  });

  it("returns original WAVs in the order requested for a simultaneous pass", () => {
    const sources = [
      take("three", 0.5),
      take("one", 0.125),
      take("two", -0.25),
    ];
    const { content } = listenDelivery(
      sources,
      { quality: "original" },
      metadata,
    );

    expect(JSON.parse(content[0]!.text)).toStrictEqual({
      ...metadata,
      captures: sources.map(({ info }) => ({
        ...info,
        audioFrames: 480,
        audioSampleRate: 48000,
      })),
    });
    expect(content.slice(1)).toStrictEqual(
      sources.map(({ wav }) => ({
        type: "audio",
        mimeType: "audio/wav",
        data: wav.toString("base64"),
      })),
    );
  });

  it("warns only on the clipped comparison side, with A before B", () => {
    const a = take("a", -0.25);
    const b = take("b", 1.5);
    const comparison = { ...metadata, passes: 0, mismatches: ["tap"] };
    const { content } = listenDelivery(
      [a, b],
      { action: "compare", quality: "high" },
      comparison,
    );
    const audio = { audioFrames: 480, audioSampleRate: 48000 };

    expect(JSON.parse(content[0]!.text)).toStrictEqual({
      ...comparison,
      a: { ...a.info, ...audio },
      b: {
        ...b.info,
        ...audio,
        previewWarning: expect.stringMatching(/clip/i),
      },
    });
    expect(
      content
        .slice(1)
        .map((block) =>
          Buffer.from(
            (block as unknown as { data: string }).data,
            "base64",
          ).readInt16LE(44),
        ),
    ).toStrictEqual([-8192, 32767]);
  });

  it("never opens the original for metadata only", () => {
    const source = take("one");
    const result = listenDelivery(
      [{ info: source.info, wav: Buffer.alloc(0) }],
      { output: "metadata" },
      metadata,
    );

    expect(result.content).toHaveLength(1);
    expect(JSON.parse(result.content[0]!.text)).toStrictEqual({
      ...metadata,
      ...source.info,
    });
  });

  it("interprets retrieve offsets and lengths in seconds without changing the capture", () => {
    const source = take("one");

    source.wav.writeFloatLE(-0.75, 44 + 240 * 8);
    const { content } = listenDelivery(
      [source],
      {
        action: "retrieve",
        start: "0.005s",
        length: "0.002s",
        quality: "original",
      },
      metadata,
    );

    expect(JSON.parse(content[0]!.text)).toStrictEqual({
      ...metadata,
      ...source.info,
      audioFrames: 96,
      audioSampleRate: 48000,
      excerptStartSeconds: 0.005,
    });
    const wav = Buffer.from(
      (content[1] as unknown as { data: string }).data,
      "base64",
    );

    expect(wav).toHaveLength(44 + 96 * 8);
    expect(wav.readFloatLE(44)).toBe(-0.75);
    expect(source.info.frames).toBe(480);
  });

  it.each([
    { start: "-1s" },
    { start: "1|1" },
    { length: "1beat" },
    { length: "0s" },
    { start: "0.01s" },
  ])("rejects invalid retrieve windows %j", (window) => {
    expect(() =>
      listenDelivery(
        [take("one")],
        { action: "retrieve", ...window },
        metadata,
      ),
    ).toThrow(/seconds|excerpt/i);
  });

  it("keeps both IDs when only the combined WAVs exceed 10 MB", () => {
    const size = Math.floor(SAMPLE_AUDIO_LIMIT_BYTES / 16);
    const a = take("a", 0, size);
    const b = take("b", 0, size);
    const { content } = listenDelivery(
      [a, b],
      { action: "compare", quality: "original" },
      metadata,
    );

    expect(content).toHaveLength(1);
    expect(JSON.parse(content[0]!.text)).toStrictEqual({
      ...metadata,
      a: a.info,
      b: b.info,
      output: "metadata",
      detail: expect.stringMatching(/10 MB.*retrieve.*excerpt/i),
    });
  });

  it("drops the whole batch if the last block exceeds the attachment budget", () => {
    const a = take("a");
    const b = take("b");

    vi.spyOn(performance, "now")
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(10)
      .mockReturnValue(SAMPLE_AUDIO_READ_TIMEOUT_MS + 1);
    const { content } = listenDelivery([a, b], {}, metadata);

    expect(content).toHaveLength(1);
    expect(JSON.parse(content[0]!.text)).toStrictEqual({
      ...metadata,
      captures: [a.info, b.info],
      output: "metadata",
      detail: expect.stringMatching(/time.*retrieve.*excerpt/i),
    });
  });
});
