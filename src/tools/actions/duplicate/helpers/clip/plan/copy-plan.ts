// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import {
  isTakeLaneClip,
  type ArrangementTrack,
} from "#src/tools/shared/arrangement/helpers/take-lanes.ts";
import { pairValues } from "#src/tools/shared/validation/lists/list-pairing.ts";
import { requireSameLength } from "#src/tools/shared/validation/lists/list-lengths.ts";
import { parseArrangementLength } from "../arrangement-length.ts";
import { rangeCopyLengthBeats } from "../source-range/source-start-offset.ts";

/**
 * The copies that land on the source clip's own span.
 *
 * A copy landing there overwrites the source — Live's replace behavior — so
 * the source is shorter afterwards and every copy made after it would be a copy
 * of the leftover. Those copies have to be made last, which keeps the rest of
 * the fan-out copying the whole clip, and makes the result independent of the
 * order the destinations happened to be listed in. Two or more are made from a
 * spare of the source, since each trims it for the next.
 *
 * A copy is in the way only when it lands on the source's own lane and the span
 * it clears — `spanBeats` forward from its start — reaches the source, the same
 * overlap test `clearClipAtDuplicateTarget` uses.
 * @param source - The clip being copied
 * @param targets - Destination per copy
 * @param positions - Start position per copy, in Ableton beats
 * @param spanBeats - How far each copy clears forward from its start, per copy
 * @returns The indexes of the copies that go over the source
 */
export function copiesOverSource(
  source: LiveAPI,
  targets: ArrangementTrack[],
  positions: number[],
  spanBeats: number[],
): Set<number> {
  // A session source is never in the way: nothing about it lives on the
  // arrangement timeline the copies are clearing.
  if (source.getProperty("is_arrangement_clip") !== 1) {
    return new Set();
  }

  const sourceTrackIndex = source.trackIndex;
  const sourceLane = source.takeLaneIndex;
  const sourceStart = source.getProperty("start_time") as number;
  const sourceEnd = source.getProperty("end_time") as number;
  // Every lane is written on its own, so only a copy landing on the source's
  // own lane can reach it — null is the main lane on both sides, so this
  // compares like with like.
  const sameLane = (i: number): boolean =>
    (targets[i] as ArrangementTrack).takeLane === sourceLane;
  // An unknown source track counts as every track and every lane, matching
  // clearClipAtDuplicateTarget: guessing wrong the other way loses content.
  const overwritesSource = (i: number): boolean =>
    (sourceTrackIndex == null ||
      ((targets[i] as ArrangementTrack).trackIndex === sourceTrackIndex &&
        sameLane(i))) &&
    (positions[i] as number) < sourceEnd &&
    (positions[i] as number) + (spanBeats[i] as number) > sourceStart;

  return new Set(positions.flatMap((_, i) => (overwritesSource(i) ? [i] : [])));
}

/**
 * How far one copy clears forward from its start, in beats.
 *
 * An explicit `arrangementLength` is the span the copy fills; otherwise a copy
 * is the source's own length. Every length was checked before any copy, so
 * this one parses.
 *
 * A take-lane source's copies are re-created at its own length and resized
 * after. On a lane growing clears nothing, so such a copy clears exactly the
 * source's length. Promoted to the main lane, growing clears ahead, so it
 * reaches the longer of the two. Ordering a copy against a shorter span is how
 * it lands in the safe bucket while really overwriting a source.
 * @param source - The clip being copied
 * @param arrangementLength - The raw arrangementLength param
 * @param songTimeSigNumerator - Song time signature numerator
 * @param songTimeSigDenominator - Song time signature denominator
 * @param toTakeLane - Whether the copy lands on a take lane
 * @param sourceStart - Where in the clip the copy starts, when not its start
 * @returns Span in beats
 */
export function copySpanBeats(
  source: LiveAPI,
  arrangementLength: string | undefined,
  songTimeSigNumerator: number,
  songTimeSigDenominator: number,
  toTakeLane: boolean,
  sourceStart?: string,
): number {
  if (arrangementLength == null) {
    return knownCopyLength(source, sourceStart);
  }

  const asked = parseArrangementLength(
    arrangementLength,
    songTimeSigNumerator,
    songTimeSigDenominator,
  );

  if (!isTakeLaneClip(source)) {
    return asked;
  }

  const own = knownCopyLength(source);

  return toTakeLane ? own : Math.max(own, asked);
}

/**
 * The source's own copy length, or NaN when the clip can't be read. Planning
 * runs before any copy, so an unreadable clip fails on its own copy later, not
 * the whole call here.
 * @param source - The clip being copied
 * @param sourceStart - Where in the clip the copy starts, when not its start
 * @returns The length in beats, or NaN
 */
export function knownCopyLength(source: LiveAPI, sourceStart?: string): number {
  try {
    return rangeCopyLengthBeats(source, sourceStart);
  } catch {
    return Number.NaN;
  }
}

/** The copies a call makes, and where each one sits in what was requested. */
interface CopyPlan {
  /** How many copies were asked for, including any that can't be made. */
  copies: number;
  targets: ArrangementTrack[];
  positions: number[];
  /** Per copy, its place in the requested list — the name and color it takes. */
  requestIndices: number[];
  /**
   * Where every requested copy was headed, including the ones that can't be
   * made: a destination with no copy still reports the place it aimed at.
   */
  requestedTargets: (ArrangementTrack | null)[];
  requestedPositions: (number | null)[];
}

/**
 * Pairs each requested destination with a position, dropping the copies that
 * can't be made but keeping the count and numbering of what was asked for.
 *
 * The count outlives the drop: name and color are counted per requested copy, so
 * renumbering here would slide every name after a gap onto the wrong clip — and
 * a 2-copy call collapsing to 1 stops splitting them at all, sending Live the
 * whole comma-separated string as one color.
 * @param requested - Resolved destinations, null where the copy can't be made
 * @param positionsInBeats - Start positions, in Ableton beats
 * @param startParam - The param the caller wrote the positions in
 * @returns The copies to make, and how many were asked for
 */
export function planCopies(
  requested: (ArrangementTrack | null)[],
  positionsInBeats: number[],
  startParam = "arrangementStart",
): CopyPlan {
  // toPath and arrangementStart each set a copy count. One value covers every
  // copy; two real lists have to agree, and a call where they don't is refused
  // before any copy is made. The counts compared are the per-source ones — the
  // destinations were already shared out across the sources. Nothing cycles;
  // see `list-pairing.ts`.
  requireSameLength(
    { param: "toPath", count: requested.length },
    { param: startParam, count: positionsInBeats.length },
  );

  const copies = Math.max(requested.length, positionsInBeats.length);
  const targets = pairValues(requested, copies, {
    param: "toPath",
    noun: "destination",
    item: "copy",
    shortfall: "were not made",
  });
  const positions = pairValues(positionsInBeats, copies, {
    param: startParam,
    noun: "position",
    item: "copy",
    shortfall: "were not made",
  });
  const requestIndices = targets.flatMap((target, i) =>
    target == null || positions[i] == null ? [] : [i],
  );

  return {
    copies,
    targets: requestIndices.map((i) => targets[i] as ArrangementTrack),
    positions: requestIndices.map((i) => positions[i] as number),
    requestIndices,
    requestedTargets: targets,
    requestedPositions: positions,
  };
}
