// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import {
  type AudioMetrics,
  isCeiling,
  LISTENER_BANDS,
  type ListenerBand,
} from "./listener-reading.ts";

// A side this much quieter than the other is as good as silent.
const ONE_SIDED_DB = 40;

/** Left minus right in dB per band; a ceiling band is left out. */
export type LeftMinusRight = Partial<Record<ListenerBand, number>>;

/**
 * Left minus right per band. Only worth showing for a track others feed (main
 * or a group): its listener hears them after their pans, while a plain track's
 * listener sits before its own.
 * @param m - A reading's numbers
 * @returns e.g. "L-R sub -11 bass -9 pres +5 bril L only", or undefined from a
 *   listener built before per-side bands
 */
export function sidesLine(m: AudioMetrics): string | undefined {
  const lr = leftMinusRight(m);

  if (lr == null) {
    return undefined;
  }

  const parts = LISTENER_BANDS.flatMap((band) => {
    const db = lr[band];

    return db == null ? [] : [`${band} ${sideLabel(db)}`];
  });

  // The loudest band is never a ceiling, so there is always one.
  return `L-R ${parts.join(" ")}`;
}

/**
 * @param m - A reading's numbers
 * @returns Left minus right per band, rounded, leaving out ceiling bands
 *   (mostly leakage); undefined from a listener built before per-side bands
 */
export function leftMinusRight(m: AudioMetrics): LeftMinusRight | undefined {
  const { bandsL, bandsR } = m;

  if (bandsL == null || bandsR == null) {
    return undefined;
  }

  const out: LeftMinusRight = {};

  for (const band of LISTENER_BANDS) {
    if (!isCeiling(m, band)) {
      out[band] = Math.round(bandsL[band] - bandsR[band]);
    }
  }

  return out;
}

/**
 * The bands whose left-right balance moved, for a compare.
 * @param a - The first range's numbers
 * @param b - The second range's numbers
 * @returns e.g. ["pres L-R +5→+1"]
 */
export function sideChanges(a: AudioMetrics, b: AudioMetrics): string[] {
  const x = leftMinusRight(a);
  const y = leftMinusRight(b);

  if (x == null || y == null) {
    return [];
  }

  return LISTENER_BANDS.flatMap((band) => {
    const from = x[band];
    const to = y[band];

    return from == null || to == null || Math.abs(to - from) < 1.5
      ? []
      : [`${band} L-R ${sideLabel(from)}→${sideLabel(to)}`];
  });
}

function sideLabel(db: number): string {
  if (db >= ONE_SIDED_DB) {
    return "L only";
  }

  if (db <= -ONE_SIDED_DB) {
    return "R only";
  }

  return db > 0 ? `+${db}` : `${db}`;
}
