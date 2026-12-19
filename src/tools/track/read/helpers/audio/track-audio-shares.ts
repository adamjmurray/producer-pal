// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import {
  type AudioMetrics,
  type BarRange,
  isCeiling,
  LISTENER_BANDS,
  type ListenerBand,
} from "./listener-reading.ts";
import { type SidePower } from "./live-pan-law.ts";
import { type Contributor, contributors } from "./track-audio-contributors.ts";
import { leftMinusRight } from "./track-audio-sides.ts";

/** How many tracks to name per band, and the smallest share worth naming. */
const TOP = 2;
const MIN_SHARE = 0.1;

/** A side this much louder than the other gets its own top track. */
const LOPSIDED_DB = 3;

/**
 * Which tracks make up each band of a mix (main or a group), from their
 * listeners, after their faders and pans. Models found the track behind a
 * jump only by muting tracks one by one; a track that plays where nothing else
 * does can stand out while adding little to the mix's level.
 * @param mixId - The mix's track id
 * @param m - The mix's numbers
 * @param range - The bars read
 * @returns The line, or undefined for a plain track or a mix with nothing to name
 */
export function bandShares(
  mixId: string,
  m: AudioMetrics,
  range: BarRange,
): string | undefined {
  const mix = contributors(range, mixId, "");

  if (mix == null) {
    return undefined;
  }

  const unheard =
    mix.unheard.length === 0
      ? ""
      : `Not counted (nothing measured): ${mix.unheard.join(", ")}.`;

  if (mix.parts.length === 0) {
    return unheard === "" ? undefined : unheard;
  }

  const lr = leftMinusRight(m);
  const bands = LISTENER_BANDS.filter((band) => !isCeiling(m, band)).map(
    (band) => {
      const db = lr?.[band];
      const side =
        db == null || Math.abs(db) < LOPSIDED_DB
          ? undefined
          : db > 0
            ? "l"
            : "r";

      return `${band} ${shareText(mix.parts, band, side)}`;
    },
  );
  const tail = unheard === "" ? "" : ` ${unheard}`;

  return `Tracks behind each band (after fader and pan): ${bands.join(" | ")}.${tail}`;
}

// e.g. "Violins I 60%, Violas 15%; L Violins I 75%"
function shareText(
  parts: Contributor[],
  band: ListenerBand,
  side: "l" | "r" | undefined,
): string {
  const perSide = parts.every((p) => p.sides != null);
  const all = ranked(parts, (p) => total(p, band, perSide));
  const top = all
    .filter(([, share], i) => i === 0 || share >= MIN_SHARE)
    .slice(0, TOP)
    .map(([name, share]) => `${name} ${percent(share)}`)
    .join(", ");

  if (side == null || !perSide) {
    return top;
  }

  const [name, share] = ranked(parts, (p) => sidesOf(p)[band][side])[0] as [
    string,
    number,
  ];
  const [topName, topShare] = all[0] as [string, number];

  // Only when the louder side tells more: another track, or a bigger share.
  return name === topName && share - topShare < MIN_SHARE
    ? top
    : `${top}; ${side.toUpperCase()} ${name} ${percent(share)}`;
}

// Each part's share of the band, biggest first.
function ranked(
  parts: Contributor[],
  power: (part: Contributor) => number,
): [string, number][] {
  const powers = parts.map((p) => [p.name, power(p)] as [string, number]);
  const sum = powers.reduce((acc, [, p]) => acc + p, 0);

  return powers
    .map(
      ([name, p]) =>
        [name, p / Math.max(sum, Number.MIN_VALUE)] as [string, number],
    )
    .toSorted((x, y) => y[1] - x[1]);
}

// Both sides' power, or mid's when any listener predates per-side bands, so
// every part is weighed the same way.
function total(
  part: Contributor,
  band: ListenerBand,
  perSide: boolean,
): number {
  if (!perSide) {
    return 10 ** (part.bands[band] / 10);
  }

  const { l, r } = sidesOf(part)[band];

  return l + r;
}

// Only called once every part is known to have sides.
function sidesOf(part: Contributor): Record<ListenerBand, SidePower> {
  return part.sides as Record<ListenerBand, SidePower>;
}

function percent(share: number): string {
  return `${Math.round(share * 100)}%`;
}
