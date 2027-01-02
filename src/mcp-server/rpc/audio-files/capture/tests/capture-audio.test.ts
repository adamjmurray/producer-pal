// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { buildWav, WAV_FLOAT } from "../../build-wav.ts";
import { cutCaptureAudio, parseCaptureRange } from "../capture-audio.ts";

describe("parseCaptureRange", () => {
  const request = { start: "55|1", length: "4bar" };

  it("keeps fractional bars and separates beats and seconds", () => {
    expect(parseCaptureRange(request)).toStrictEqual({
      bar: 55,
      beat: 1,
      bars: 4,
      lengthQ: 0,
      preBars: 1,
      preQ: 0,
      preSec: 0,
      tail: 0,
    });
    expect(
      parseCaptureRange({
        start: "54|4.75",
        length: "1.25beats",
        preroll: "0.5s",
        tail: "0.375s",
      }),
    ).toStrictEqual({
      bar: 54,
      beat: 4.75,
      bars: 0,
      lengthQ: 1.25,
      preBars: 0,
      preQ: 0,
      preSec: 0.5,
      tail: 0.375,
    });
    expect(
      parseCaptureRange({ ...request, length: "1.5bar", preroll: "2beats" }),
    ).toStrictEqual(expect.objectContaining({ bars: 1.5, preQ: 2 }));
  });

  it.each([
    { start: "0|1" },
    { start: "1|0" },
    { length: "1s" },
    { length: "0beat" },
    { length: "129bar" },
    { length: "9".repeat(400) + "beats" },
    { preroll: "0.25bar" },
    { preroll: "121s" },
    { preroll: "-1beat" },
    { tail: "3bar" },
    { tail: "61s" },
  ])("rejects %j", (bad) => {
    expect(() => parseCaptureRange({ ...request, ...bad })).toThrow(/Use /);
  });
});

const rate = 8000;
const pad = 512;
const start = pad + rate / 2;
const stride = 36;
const phaseOffset = (frame: number) => 44 + frame * stride + 32;

function recording(acceleration = 0) {
  const count = start + 4 * rate;
  const samples = new Float32Array(9 * count);

  for (let frame = pad; frame < count; frame++) {
    const t = (frame - pad) / rate;
    const q = 2.75 + 2 * t + acceleration * Math.max(0, t - 0.5) ** 2;

    samples[9 * frame + 8] = q % 1;
  }

  const raw = buildWav(
    { channels: 9, sampleRate: rate, bitsPerSample: 32, formatTag: WAV_FLOAT },
    Buffer.from(samples.buffer),
  );
  const options = {
    sampleRate: rate,
    range: {
      from: 2.75,
      begin: 3.75,
      end: 10.25,
      bars: [3.75, 6.75, 10.25],
      tail: 0,
    },
    firstClock: { running: 1, flags: 18, ppq: 2.8 },
    lastClock: { running: 1, flags: 31, ppq: 10.5 },
    requestedBars: 2,
    offsetFrames: 0,
    pairs: [0],
  };

  return { raw, options };
}

function extensible(raw: Buffer) {
  const wav = Buffer.concat([
    raw.subarray(0, 36),
    Buffer.alloc(24),
    Buffer.from("JUNK\x01\0\0\0xx"),
    raw.subarray(36),
  ]);

  wav.writeUInt32LE(wav.length - 8, 4);
  wav.writeUInt32LE(40, 16);
  wav.writeUInt16LE(65534, 20);
  wav.writeUInt16LE(22, 36);
  wav.writeUInt16LE(32, 38);
  Buffer.from("0300000000001000800000aa00389b71", "hex").copy(wav, 44);

  return wav;
}

describe("cutCaptureAudio", () => {
  it.each([0, 256, -128])(
    "cuts all pairs on one pickup with %i frames of correction",
    (offsetFrames) => {
      const { raw, options } = recording();
      const pairs = [2, 0, 3, 1];
      const frames = rate * 3.25;

      for (const pair of pairs) {
        const at = 44 + (start + offsetFrames) * stride + pair * 8;

        raw.writeFloatLE(pair + 0.25, at);
        raw.writeFloatLE(-0.5, at + 4);
        raw.writeFloatLE(1, at + frames * stride);
      }

      const takes = cutCaptureAudio(extensible(raw), {
        ...options,
        offsetFrames,
        pairs,
      });

      expect(takes.map((take) => take.wav.readFloatLE(44))).toStrictEqual([
        2.25, 0.25, 3.25, 1.25,
      ]);

      for (const take of takes) {
        expect(take).toStrictEqual(
          expect.objectContaining({
            startFrame: start + offsetFrames,
            clockStartFrame: start,
            frames,
          }),
        );
        const { wav } = take;

        expect(wav).toHaveLength(44 + frames * 8);
        expect(wav.readUInt16LE(20)).toBe(WAV_FLOAT);
        expect(wav.readUInt16LE(22)).toBe(2);
        expect(wav.readUInt32LE(24)).toBe(rate);
        expect(wav.readFloatLE(48)).toBe(-0.5);
        expect(wav.subarray(52).every((byte) => byte === 0)).toBe(true);
      }
    },
  );

  it("uses the final bar's meter under a tempo ramp, then appends the tail", () => {
    const { raw, options } = recording(0.125);

    options.range.tail = 0.25;
    const [take] = cutCaptureAudio(raw, { ...options, requestedBars: 1.5 });
    // Invert q(t) = 2t + t²/8 at 3 + 3.5/2 quarter notes.
    const seconds = (Math.sqrt(4 + 4.75 / 2) - 2) * 4;

    expect(take?.frames).toBe(Math.round(seconds * rate) + 2000);
    expect(options.range.end).toBe(10.25);
  });

  it("ignores a stale stopped phase and allows short clamps at the wrap", () => {
    const { raw, options } = recording();

    for (let i = 0; i < pad + 64; i++) {
      raw.writeFloatLE(0.125, phaseOffset(i));
    }

    for (let i = pad + 1000; i < pad + 1064; i++) {
      raw.writeFloatLE(1, phaseOffset(i));
    }

    const range = { ...options.range, bars: [3.75], end: 4.125 };
    const [take] = cutCaptureAudio(raw, {
      ...options,
      range,
      requestedBars: 0,
    });

    expect(take).toStrictEqual(
      expect.objectContaining({ startFrame: start, frames: 1500 }),
    );
  });

  it("rejects bad absolute clocks, boundaries and channel selections", () => {
    const { raw, options } = recording();
    const { firstClock, lastClock, range } = options;

    for (const invalid of [
      { firstClock: { ...firstClock, flags: 0 } },
      { firstClock: { ...firstClock, ppq: 3.75 } },
      { lastClock: { ...lastClock, running: 0 } },
      { lastClock: { ...lastClock, ppq: 8 } },
      { requestedBars: 2.5 },
      { range: { ...range, end: range.begin } },
      { range: { ...range, bars: [3.75, 2, 10.25] } },
      { pairs: [4] },
      { pairs: [] },
      { pairs: [1.25] },
      { sampleRate: 44100 },
      { offsetFrames: 0.5 },
      { offsetFrames: 1601 },
    ]) {
      expect(() => cutCaptureAudio(raw, { ...options, ...invalid })).toThrow(
        /host time|boundaries|range|channel|rate|guard/,
      );
    }
  });

  it("rejects a recording that runs out before the end beat", () => {
    const { raw, options } = recording();
    const range = { ...options.range, bars: [3.75], end: 12 };
    const lastClock = { ...options.lastClock, ppq: 12 };

    expect(() =>
      cutCaptureAudio(raw, { ...options, range, lastClock, requestedBars: 0 }),
    ).toThrow(/incomplete/i);
  });

  it("rejects missing guard frames on either edge", () => {
    const { raw, options } = recording();
    const range = { ...options.range, begin: 2.75, bars: [2.75], tail: 0.7 };

    for (const offsetFrames of [-600, 500]) {
      expect(() =>
        cutCaptureAudio(raw, {
          ...options,
          range,
          requestedBars: 0,
          offsetFrames,
        }),
      ).toThrow(/guard/i);
    }
  });

  it("rejects stopped, missing, late and discontinuous phase", () => {
    const { raw, options } = recording();

    options.range.tail = 1;
    expect(() => cutCaptureAudio(raw, options)).toThrow(/incomplete/i);
    options.range.tail = 0;
    raw.writeFloatLE(0.9, phaseOffset(start + 100));
    expect(() => cutCaptureAudio(raw, options)).toThrow(/phase.*4612/i);
    raw.fill(0, 44, phaseOffset(pad + 400));
    expect(() => cutCaptureAudio(raw, options)).toThrow(/initial/i);
    raw.fill(0, 44);
    expect(() => cutCaptureAudio(raw, options)).toThrow(/moving/i);
  });

  it("rejects corrupt or incomplete Max buffers", () => {
    const { raw, options } = recording();

    for (const [position, value] of [
      [0, 0],
      [8, 0],
      [12, 0],
      [36, 0],
      [20, 1],
      [22, 8],
      [32, 35],
      [34, 24],
      [40, 1],
    ] as const) {
      const bad = Buffer.from(raw);

      bad.writeUInt32LE(value, position);
      expect(() => cutCaptureAudio(bad, options)).toThrow(/WAV/);
    }

    expect(() => cutCaptureAudio(raw.subarray(0, -1), options)).toThrow(/WAV/);
    raw.writeUInt32LE(raw.length - 48, 40);
    expect(() => cutCaptureAudio(raw, options)).toThrow(/Truncated WAV header/);
    raw.writeUInt32LE(raw.length - 44, 40);
    raw.writeFloatLE(Number.NaN, 44 + start * stride);
    expect(() => cutCaptureAudio(raw, options)).toThrow(/finite/i);
  });
});
