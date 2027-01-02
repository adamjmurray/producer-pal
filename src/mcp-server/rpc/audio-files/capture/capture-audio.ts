// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { buildWav, WAV_FLOAT, WAV_PCM } from "../build-wav.ts";
import {
  CAPTURE_CHANNELS,
  captureClockCut,
  type CaptureTiming,
} from "./helpers/capture-clock.ts";
import { readCaptureWav } from "./helpers/capture-wav.ts";
import { resamplePreview } from "./helpers/resample-preview.ts";

interface CaptureRequest {
  start: string;
  length: string;
  preroll?: string;
  tail?: string;
}

interface ParsedRange {
  bar: number;
  beat: number;
  bars: number;
  lengthQ: number;
  preBars: number;
  preQ: number;
  preSec: number;
  tail: number;
}

interface CaptureTake {
  wav: Buffer;
  startFrame: number;
  clockStartFrame: number;
  frames: number;
}

interface CapturePreview {
  wav: Buffer;
  frames: number;
  sampleRate: number;
  previewWarning?: string;
}

/**
 * @param raw - Max multichannel float recording
 * @param options - Capture timing and zero-based stereo pairs in request order
 * @returns Native stereo WAVs sharing both cut boundaries
 */
export function cutCaptureAudio(
  raw: Buffer,
  options: CaptureTiming & { pairs: number[] },
): CaptureTake[] {
  const { samples, sampleRate } = readCaptureWav(raw, CAPTURE_CHANNELS);

  if (sampleRate !== options.sampleRate) {
    throw new Error("Recording sample rate disagrees with Live");
  }

  const { pairs } = options;

  if (
    pairs.length === 0 ||
    pairs.length > 4 ||
    pairs.some((p) => !Number.isInteger(p) || p < 0 || p >= 4)
  ) {
    throw new Error("Invalid capture channel selection");
  }

  const cut = captureClockCut(samples, options);

  return pairs.map((pair) => {
    const stereo = new Float32Array(2 * cut.frames);
    let index = cut.startFrame * CAPTURE_CHANNELS + pair * 2;

    for (let i = 0; i < stereo.length; i += 2) {
      stereo[i] = samples[index] as number;
      stereo[i + 1] = samples[index + 1] as number;
      index += CAPTURE_CHANNELS;
    }

    return { ...cut, wav: floatWav(stereo, sampleRate) };
  });
}

/**
 * @param request - Arrangement position, duration and optional guards
 * @returns Positions in the units Live needs, with fractional bars intact
 */
export function parseCaptureRange(request: CaptureRequest): ParsedRange {
  const { preroll: leadIn = "1bar", tail: tailTime = "0s" } = request;
  const pos = /^([1-9]\d{0,5})\|([1-9]\d?(?:\.\d+)?)$/.exec(request.start);
  const duration = /^(\d+(?:\.\d+)?)(bar|beats?)$/.exec(request.length);
  const pre = /^(\d+(?:\.\d+)?)(bar|beats?|s)$/.exec(leadIn);
  const tail = /^(\d+(?:\.\d+)?)s$/.exec(tailTime);
  const length = Number(duration?.[1]);
  const preroll = Number(pre?.[1]);

  if (
    !pos ||
    !duration ||
    !pre ||
    !tail ||
    length <= 0 ||
    !Number.isFinite(length) ||
    preroll > 120 ||
    Number(tail[1]) > 60
  ) {
    throw new Error(
      "Use bar|beat, positive bars or beats, preroll up to 120 bars, beats or seconds and a tail up to 60 seconds.",
    );
  }

  const bars = duration[2] === "bar" ? length : 0;
  const preBars = pre[2] === "bar" ? preroll : 0;

  if (bars > 128 || !Number.isInteger(preBars)) {
    throw new Error(
      "Use up to 128 bars and whole bars for preroll, or specify beats.",
    );
  }

  return {
    bar: Number(pos[1]),
    beat: Number(pos[2]),
    bars,
    lengthQ: bars ? 0 : length,
    preBars,
    preQ: (pre[2] as string).startsWith("beat") ? preroll : 0,
    preSec: pre[2] === "s" ? preroll : 0,
    tail: Number(tail[1]),
  };
}

/**
 * @param wav - Cached native stereo WAV
 * @param quality - Preview rate or original float audio
 * @param startSeconds - Zero-based offset into the take
 * @param lengthSeconds - Duration or the remaining take
 * @returns The complete excerpt at its original level
 */
export function previewCaptureAudio(
  wav: Buffer,
  quality: "standard" | "high" | "original",
  startSeconds = 0,
  lengthSeconds?: number,
): CapturePreview {
  const { samples, sampleRate: rate } = readCaptureWav(wav, 2);
  const start = Math.round(startSeconds * rate);
  const length =
    lengthSeconds == null
      ? samples.length / 2 - start
      : Math.round(lengthSeconds * rate);

  if (!(
    startSeconds >= 0 &&
    length > 0 &&
    start + length <= samples.length / 2
  )) {
    throw new Error("Excerpt must fit inside the captured audio");
  }

  const source = samples.subarray(2 * start, 2 * (start + length));

  if (quality === "original") {
    return { wav: floatWav(source, rate), frames: length, sampleRate: rate };
  }

  const sampleRate = quality === "standard" ? 24000 : 48000;
  const frames = Math.max(1, Math.round((length * sampleRate) / rate));
  const { pcm, clipped } = resamplePreview(source, rate, sampleRate, frames);

  return {
    wav: buildWav(
      { channels: 2, sampleRate, formatTag: WAV_PCM, bitsPerSample: 16 },
      pcm,
    ),
    frames,
    sampleRate,
    ...(clipped && {
      previewWarning: "PCM preview clipped. Use original for float audio.",
    }),
  };
}

function floatWav(samples: Float32Array, sampleRate: number): Buffer {
  return buildWav(
    { channels: 2, sampleRate, formatTag: WAV_FLOAT, bitsPerSample: 32 },
    Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength),
  );
}
