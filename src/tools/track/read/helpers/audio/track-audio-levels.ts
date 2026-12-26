// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type AudioMetrics } from "./listener-reading.ts";

// listener.js sends `above` for these levels: -3 dBFS, then every 3 dB down.
const ABOVE_STEP_DB = 3;
const ABOVE_COUNT = 8;
// A share under this reads as none: under a sample in ten thousand.
const MIN_PERCENT = 0.01;

/**
 * The fields that say how a reading's level is spread: the loudness a part
 * mostly sits at, how much of it is near full scale, and how far its highest
 * peaks stand out. For setting a compressor, limiter or clipper. Listeners
 * built before a field don't send it, and one that doesn't look right is left
 * out.
 * @param m - A reading's numbers
 * @returns "spread -24/-18/-13", "above -3dB 0.2% -6dB 4%" ("above none" when
 * it sent counts and no level has samples over it) and "spike 18", whichever it
 * has
 */
export function levelFields(m: AudioMetrics): string[] {
  return [
    loudnessSpread(m.lufsSpread),
    timeAbove(m.above),
    peakSpike(m.spike),
  ].filter((field) => field != null);
}

// 10th, 50th and 95th percentile of the 400 ms loudness, in whole LUFS.
function loudnessSpread(spread: unknown): string | undefined {
  if (
    !Array.isArray(spread) ||
    spread.length !== 3 ||
    !spread.every(isNumber)
  ) {
    return undefined;
  }

  return `spread ${spread.map((lufs) => Math.round(lufs)).join("/")}`;
}

// Only the levels some of the samples are above, with two significant digits.
// A valid field with none says so: leaving it out reads like an old listener.
function timeAbove(counts: unknown): string | undefined {
  if (
    !Array.isArray(counts) ||
    counts.length !== ABOVE_COUNT ||
    !counts.every(isNumber)
  ) {
    return undefined;
  }

  const shown = counts.flatMap((percent, i) =>
    percent < MIN_PERCENT
      ? []
      : [`-${(i + 1) * ABOVE_STEP_DB}dB ${Number(percent.toPrecision(2))}%`],
  );

  return `above ${shown.length === 0 ? "none" : shown.join(" ")}`;
}

// How far the highest peaks stand over the level around them, in whole dB.
function peakSpike(spike: unknown): string | undefined {
  return isNumber(spike) ? `spike ${Math.round(spike)}` : undefined;
}

function isNumber(x: unknown): x is number {
  return typeof x === "number" && Number.isFinite(x);
}
