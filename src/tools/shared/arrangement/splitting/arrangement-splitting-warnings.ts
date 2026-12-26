// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// What a split call says about the parts of the request that did nothing.
// Splitting several clips at one song position is the point, so a position
// missing SOME clips is expected and silent. What has to be said out loud is a
// call that cut nothing at all, or a position that cut nothing anywhere.

import { abletonBeatsToBarBeat } from "#src/notation/barbeat/time/barbeat-time.ts";
import { emitWarning } from "#src/shared/max/v8-max-console.ts";
import { type SplitMode } from "#src/tools/shared/arrangement/arrangement-splitting.ts";
import { splitOffsetsInside } from "./arrangement-splitting-rescan.ts";
import { songMeter } from "#src/tools/shared/validation/helpers/song-meter.ts";

/** Where a clip the call would cut sits, held until the whole call is known. */
export interface SplitClipSpan {
  clipId: string;
  clipArrangementStart: number;
  clipLength: number;
}

interface SplitOutcome {
  /** Every position the caller asked for, in order */
  splitPoints: number[];
  mode: SplitMode;
  /** The clips measured for a cut that no split point fell inside */
  misses: SplitClipSpan[];
  /** Indices of the positions that fell inside a clip measured for a cut */
  usedPoints: Set<number>;
  /** The clips refused a cut, whose own entries say why */
  refused: SplitClipSpan[];
}

/**
 * Warn about the positions no clip in the call spans. One inside a clip that
 * was refused is spanned: that clip's entry already says why it wasn't cut.
 * @param outcome - What the call asked for and what each clip made of it
 */
export function warnUnspannedPoints(outcome: SplitOutcome): void {
  const { splitPoints, mode, refused } = outcome;
  const misses = [...outcome.misses];
  const spanned = new Set(outcome.usedPoints);

  for (const span of refused) {
    const inside = splitOffsetsInside(
      splitPoints,
      mode,
      span.clipArrangementStart,
      span.clipLength,
    );

    if (inside.length === 0) {
      misses.push(span);
    }

    for (const { index } of inside) {
      spanned.add(index);
    }
  }

  if (spanned.size > 0) {
    warnUnusedSplitPoints(splitPoints, spanned, mode);
  } else if (misses.length > 0) {
    warnNothingSplit(misses, mode);
  }
}

/**
 * Warn that nothing was cut, naming the span the caller should have aimed at in
 * whichever coordinates it used.
 *
 * Only for the call that cut nothing anywhere. When something was cut,
 * {@link warnUnusedSplitPoints} reports the narrower failure.
 * @param misses - The clips no split point fell inside
 * @param mode - How the caller's positions are read
 */
export function warnNothingSplit(
  misses: SplitClipSpan[],
  mode: SplitMode,
): void {
  const toBarBeat = barBeatFormatter();
  const spans = misses
    .map(({ clipId, clipArrangementStart, clipLength }) =>
      mode.origin === "song"
        ? `${clipId} (${toBarBeat(clipArrangementStart)} to ${toBarBeat(clipArrangementStart + clipLength)})`
        : `${clipId} (1|1 to ${toBarBeat(clipLength)})`,
    )
    .join(", ");

  const where =
    mode.origin === "song"
      ? "Positions are on the song timeline; the clips span"
      : "Positions are relative to each clip's start (1|1), and must be before its end; the clips span";

  emitWarning(
    `${mode.param} cut nothing: no split point falls inside any of the clips. ${where} ${spans}.`,
  );
}

/**
 * Warn about the positions that cut nothing anywhere, once something was cut.
 * A cut clip makes the result look like the call worked, and the clips a
 * position missed come back unchanged with nothing to say they were meant to
 * be cut — absence a model reads as success.
 * @param splitPoints - Every position the caller asked for, in order
 * @param usedPoints - Indices of the positions that fell inside some clip
 * @param mode - How the caller's positions are read
 */
export function warnUnusedSplitPoints(
  splitPoints: number[],
  usedPoints: Set<number>,
  mode: SplitMode,
): void {
  const unused = splitPoints.filter((_, index) => !usedPoints.has(index));

  if (unused.length === 0) {
    return;
  }

  const toBarBeat = barBeatFormatter();
  const positions = unused.map((point) => toBarBeat(point)).join(", ");
  const why =
    mode.origin === "song"
      ? "no clip in the call spans"
      : "positions are relative to each clip's start, and no clip is long enough for";

  emitWarning(
    `${mode.param} cut nothing at ${positions}: ${why} ${unused.length === 1 ? "it" : "them"}.`,
  );
}

/**
 * A bar|beat formatter in the song's meter, for warning text.
 * @returns Beats to "bar|beat"
 */
function barBeatFormatter(): (beats: number) => string {
  const { numerator, denominator } = songMeter();

  return (beats) => abletonBeatsToBarBeat(beats, numerator, denominator);
}
