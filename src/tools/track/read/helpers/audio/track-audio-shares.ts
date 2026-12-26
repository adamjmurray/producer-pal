// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import {
  type AudioMetrics,
  type BarRange,
  isCeiling,
  LISTENER_BANDS,
  type ListenerBand,
} from "./listener-reading.ts";
import {
  allPerSide,
  type Contributor,
  type MixParts,
  contributors,
  rankContributors,
  rankSideContributors,
} from "./track-audio-contributors.ts";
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

  const uncounted = notCountedLines(mix);

  if (mix.parts.length === 0) {
    return uncounted.length === 0 ? undefined : uncounted.join(" ");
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

  return [
    `Tracks behind each band (after fader and pan): ${bands.join(" | ")}.`,
    ...uncounted,
  ].join(" ");
}

/**
 * @param mix - Tracks feeding the mix
 * @returns One line per reason tracks were left out of the shares
 */
export function notCountedLines(mix: MixParts): string[] {
  return [
    notCounted("nothing measured", mix.unheard),
    notCounted("frozen, so a listener can't hear it", mix.frozen),
  ].filter((line) => line != null);
}

// Undefined when it names no track.
function notCounted(why: string, tracks: string[]): string | undefined {
  return tracks.length === 0
    ? undefined
    : `Not counted (${why}): ${tracks.join(", ")}.`;
}

// e.g. "Violins I 60%, Violas 15%; L Violins I 75%"
function shareText(
  parts: Contributor[],
  band: ListenerBand,
  side: "l" | "r" | undefined,
): string {
  const all = rankContributors(parts, band);
  const top = all
    .filter(([, share], i) => i === 0 || share >= MIN_SHARE)
    .slice(0, TOP)
    .map(([name, share]) => `${name} ${percent(share)}`)
    .join(", ");

  if (side == null || !allPerSide(parts)) {
    return top;
  }

  const [name, share] = rankSideContributors(parts, band, side)[0] as [
    string,
    number,
  ];
  const [topName, topShare] = all[0] as [string, number];

  // Only when the louder side tells more: another track, or a bigger share.
  return name === topName && share - topShare < MIN_SHARE
    ? top
    : `${top}; ${side.toUpperCase()} ${name} ${percent(share)}`;
}

function percent(share: number): string {
  return `${Math.round(share * 100)}%`;
}
