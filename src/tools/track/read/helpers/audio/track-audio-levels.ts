// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { type AudioMetrics } from "./listener-reading.ts";

// listener.js sends `above` for these levels: -3 dBFS, then every 3 dB down.
const ABOVE_STEP_DB = 3;
const ABOVE_COUNT = 8;
// A share under this reads as none: under a sample in ten thousand.
const MIN_PERCENT = 0.01;

/**
 * The fields that say how a reading's level is spread: the loudness a part
 * mostly sits at and how much of it is near full scale. For setting a
 * compressor's threshold or a limiter's ceiling. Listeners built before them
 * send neither, and a field that doesn't look right is left out.
 * @param m - A reading's numbers
 * @returns "spread -24/-18/-13" and "above -3dB 0.2% -6dB 4%" ("above none"
 * when it sent counts and no level has samples over it), whichever it has
 */
export function levelFields(m: AudioMetrics): string[] {
  return [loudnessSpread(m.lufsSpread), timeAbove(m.above)].filter(
    (field) => field != null,
  );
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

function isNumber(x: unknown): x is number {
  return typeof x === "number" && Number.isFinite(x);
}
