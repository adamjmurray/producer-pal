// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { livePath } from "#src/shared/live-api-path-builders.ts";
import { trackApiAtPath } from "#src/tools/shared/validation/path-target-lookup.ts";
import {
  type AudioMetrics,
  type BarRange,
  barsHeard,
  findListenerReading,
  LISTENER_BANDS,
  type ListenerBand,
  parseBarRange,
} from "./listener-reading.ts";

const BAND_RANGES: Record<ListenerBand, string> = {
  sub: "20-60 Hz",
  bass: "60-250 Hz",
  lmid: "250-500 Hz",
  mid: "500 Hz-2 kHz",
  pres: "2-4 kHz",
  bril: "4-6 kHz",
  air: "6-20 kHz",
};

/** A band differs from the reference when it is off by this much, level-matched. */
const BAND_LIMIT_DB = 1.5;

/** How many contributors to name per band. */
const TOP_CONTRIBUTORS = 3;

interface Contributor {
  name: string;
  /** dBFS per band, after the track's fader */
  bands: Record<ListenerBand, number>;
}

/**
 * Compare a track (the mix) with a reference track's listener: which bands
 * differ, level-matched by the median band shift, and which tracks make up
 * most of each such band.
 * @param mixId - The mix's track id
 * @param mine - The mix's numbers
 * @param range - The mix's bars
 * @param reference - Path of the reference track
 * @param referenceRange - The reference's bars; default the mix's
 * @returns Lines to add to the audio report
 */
export function compareToReference(
  mixId: string,
  mine: AudioMetrics,
  range: BarRange,
  reference: string,
  referenceRange?: string,
): string {
  const [rFrom, rTo] = parseBarRange(referenceRange) ?? range;
  let refTrack: LiveAPI;

  try {
    refTrack = trackApiAtPath(reference, "audioReference");
  } catch (error) {
    return (error as Error).message;
  }

  const listener = findListenerReading(refTrack.getChildren("devices"), [
    rFrom,
    rTo,
  ]);

  if (listener == null) {
    return `No listener on reference ${reference}. Ask the user before adding one there, then ask them to play the reference.`;
  }

  const heard = barsHeard(listener.reading);
  const ref = listener.reading.metrics;

  if (ref == null) {
    return `Reference ${heard}. Ask the user to play them, then read again.`;
  }

  const lines = [
    `vs reference ${reference} ${heard}: rms ${mine.rms} vs ${ref.rms}, peak ${mine.peak} vs ${ref.peak}, crest ${mine.crest} vs ${ref.crest}.`,
  ];
  const flagged = differingBands(mine.absBands, ref.absBands);

  if (flagged.length === 0) {
    lines.push(
      `Bands vs reference (level-matched): no band differs by ${BAND_LIMIT_DB} dB or more.`,
    );

    return lines.join("\n");
  }

  const parts = contributors(range, [mixId, refTrack.id]);

  for (const [band, diff] of flagged) {
    const sign = diff > 0 ? "+" : "";

    lines.push(
      `${BAND_RANGES[band]}: ${sign}${diff} dB vs reference (level-matched). ${shares(parts, band)}`,
    );
  }

  return lines.join("\n");
}

// Bands that differ after level-matching. Matching by the median band shift
// leaves the one band that's off standing out; matching by total level lets a
// loud band drag every other one with it.
function differingBands(
  mine: Record<ListenerBand, number>,
  ref: Record<ListenerBand, number>,
): [band: ListenerBand, diff: number][] {
  const shifts = LISTENER_BANDS.map((band) => mine[band] - ref[band]);
  const sorted = shifts.toSorted((x, y) => x - y);
  const median = sorted[Math.floor(sorted.length / 2)] as number;

  return LISTENER_BANDS.map((band, i): [ListenerBand, number] => [
    band,
    Math.round(((shifts[i] as number) - median) * 10) / 10,
  ]).filter(([, diff]) => Math.abs(diff) >= BAND_LIMIT_DB);
}

function shares(parts: Contributor[], band: ListenerBand): string {
  if (parts.length === 0) {
    return "No other track has a listener to say which tracks.";
  }

  const powers = parts.map(
    ({ name, bands }) => [name, 10 ** (bands[band] / 10)] as const,
  );
  const total = powers.reduce((sum, [, power]) => sum + power, 0);
  const top = powers
    .toSorted((x, y) => y[1] - x[1])
    .slice(0, TOP_CONTRIBUTORS)
    .map(([name, power]) => `${name} ${Math.round((100 * power) / total)}%`);

  return `Biggest contributors in the mix: ${top.join(", ")}.`;
}

// Every unmuted track and return with a listener, but the mix and reference. A
// listener sits before the fader, so the fader's gain is added; pan and sends
// are not.
function contributors(range: BarRange, skip: string[]): Contributor[] {
  const set = LiveAPI.from(livePath.liveSet);
  const tracks = [
    ...set.getChildren("tracks"),
    ...set.getChildren("return_tracks"),
  ];
  const out: Contributor[] = [];

  for (const track of tracks) {
    if (skip.includes(track.id) || Number(track.getProperty("mute")) === 1) {
      continue;
    }

    const bands = findListenerReading(track.getChildren("devices"), range)
      ?.reading.metrics?.absBands;

    if (bands == null) {
      continue;
    }

    const gain = Number(
      track.child("mixer_device").child("volume").getProperty("display_value"),
    );
    const fader = Number.isFinite(gain) ? gain : -200;

    out.push({
      name: track.getName(),
      bands: Object.fromEntries(
        LISTENER_BANDS.map((band) => [band, bands[band] + fader]),
      ) as Record<ListenerBand, number>,
    });
  }

  return out;
}
