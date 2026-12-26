// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { buildWav, WAV_FLOAT, WAV_PCM } from "../../build-wav.ts";
import { previewCaptureAudio } from "../capture-audio.ts";

function stereo(samples: Float32Array, sampleRate = 48000): Buffer {
  return buildWav(
    { formatTag: WAV_FLOAT, channels: 2, bitsPerSample: 32, sampleRate },
    Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength),
  );
}

describe("previewCaptureAudio", () => {
  it("preserves the native float samples of a zero-based excerpt", () => {
    const wav = stereo(Float32Array.of(9, 9, -1.25, 0.25, 1, 0, 9, 9));

    expect(
      previewCaptureAudio(wav, "original", 1 / 48000, 2 / 48000),
    ).toStrictEqual({
      wav: stereo(Float32Array.of(-1.25, 0.25, 1, 0)),
      frames: 2,
      sampleRate: 48000,
    });
    expect(previewCaptureAudio(wav, "original").wav).toStrictEqual(wav);
  });
  it("rejects out-of-range or empty excerpts without truncating", () => {
    const wav = stereo(new Float32Array(960));

    for (const [start, length] of [
      [-1, 0.01],
      [0.01, 0.001],
      [0.001, 0.01],
      [0, 0],
      [0, Number.NaN],
      [Infinity, 1],
      [0, 1e-9],
    ]) {
      expect(() => previewCaptureAudio(wav, "high", start, length)).toThrow(
        /fit inside/i,
      );
    }
  });
  it("retains stereo levels and the rounded frame count at both preview rates", () => {
    const samples = new Float32Array(8820);

    for (let i = 0; i < samples.length; i += 2) {
      samples[i] = 0.125;
      samples[i + 1] = -0.5;
    }

    const wav = stereo(samples, 44100);

    for (const [quality, rate] of [
      ["standard", 24000],
      ["high", 48000],
    ] as const) {
      const result = previewCaptureAudio(wav, quality);

      expect(result.frames).toBe(rate / 10);
      expect(result.sampleRate).toBe(rate);
      expect(result.wav.readUInt16LE(20)).toBe(WAV_PCM);
      expect(result.wav.readUInt16LE(34)).toBe(16);
      expect(result.wav).toHaveLength(44 + 4 * result.frames);
      expect(result.wav.readInt16LE(444)).toBe(4096);
      expect(result.wav.readInt16LE(446)).toBe(-16384);
    }

    expect(
      previewCaptureAudio(stereo(new Float32Array(10)), "standard").frames,
    ).toBe(3);
  });
  it("filters a 16 kHz tone out of the 24 kHz preview while retaining 1 kHz", () => {
    const samples = new Float32Array(9600);

    for (let i = 0; i < 4800; i++) {
      samples[2 * i] = 0.5 * Math.sin((2 * Math.PI * i) / 3);
      samples[2 * i + 1] = 0.5 * Math.sin((2 * Math.PI * i) / 48);
    }

    const { wav } = previewCaptureAudio(stereo(samples), "standard");
    const pcm = new Int16Array(wav.buffer, wav.byteOffset + 44, 4800).slice(
      200,
      -200,
    );

    expect(Math.max(...pcm.filter((_, i) => i % 2 === 0))).toBeLessThan(50);
    expect(Math.max(...pcm)).toBeGreaterThan(16000);
  });
  it("only warns for clipped samples inside the excerpt", () => {
    const wav = stereo(Float32Array.of(1.125, -1.125, 1, -1, 0.5, -0.25));
    const hot = previewCaptureAudio(wav, "high");

    expect(hot.previewWarning).toMatch(/clip/i);
    expect(hot.wav.readInt16LE(44)).toBe(32767);
    expect(hot.wav.readInt16LE(46)).toBe(-32768);
    expect(
      previewCaptureAudio(wav, "high", 1 / 48000).previewWarning,
    ).toBeUndefined();
  });
  it("checks peaks after the filter has removed or introduced overs", () => {
    const samples = new Float32Array(512);

    samples[128] = 1.1;
    expect(
      previewCaptureAudio(stereo(samples), "standard").previewWarning,
    ).toBeUndefined();
    samples.fill(0.99, 128, 320);
    expect(
      previewCaptureAudio(stereo(samples), "standard").previewWarning,
    ).toMatch(/clip/i);
  });
});
