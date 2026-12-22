// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { barBeatToMusicalBeats } from "#src/notation/barbeat/time/barbeat-time.ts";
import { type TimeRange as ParserTimeRange } from "../parser/transform-parser.ts";
import { SELECTOR_EPSILON } from "./transform-selector-epsilon.ts";

/** A range's bounds in absolute musical beats. */
interface RangeBounds {
  start: number;
  end: number;
  endExclusive: boolean;
}

// The bounds are asked for once per note, and converting them warns about a
// beat past its bar. Keeping them per parsed range says that once per call: a
// new call parses a new range.
const boundsByRange = new WeakMap<
  ParserTimeRange,
  { numerator: number; bounds: RangeBounds }
>();

/**
 * Convert a parser TimeRange (bar|beat bounds) to absolute musical-beats bounds.
 * Shared by calculateActiveTimeRange and the note-op selector so membership and
 * normalization stay in lockstep. A bound's beat field is not clamped to its bar
 * — a `+n` offset can push it past the bar and a `-n` offset can borrow below
 * beat 1 — so the conversion goes through barBeatToMusicalBeats, the same
 * normalization handed to ramp/curve. Musical beats per bar = the numerator.
 * @param timeRange - Parser time range with bar|beat bounds
 * @param numerator - Time signature numerator (musical beats per bar)
 * @returns Absolute start/end in musical beats plus the endExclusive flag
 */
export function timeRangeBoundsInMusicalBeats(
  timeRange: ParserTimeRange,
  numerator: number,
): RangeBounds {
  const known = boundsByRange.get(timeRange);

  if (known?.numerator === numerator) {
    return known.bounds;
  }

  const bounds = convertBounds(timeRange, numerator);

  boundsByRange.set(timeRange, { numerator, bounds });

  return bounds;
}

/**
 * Test whether a note's absolute musical-beats position falls within a parser
 * time range. End bound is inclusive by default; half-open (`N|*` whole-bar
 * selectors and the `-<` marker) drops a note that lands exactly on the end
 * downbeat. Comparing in the same absolute beats as the bounds keeps the
 * membership gate and the ramp/curve normalization in lockstep.
 *
 * Comparisons carry SELECTOR_EPSILON so ULP-level float drift between generated
 * note positions and parsed bounds can't drop or misroute a note. The lower
 * bound is inclusive at `start - ε`; an inclusive end admits up to `end + ε`; a
 * half-open end excludes from `end - ε` onward. The half-open end and the next
 * range's lower bound therefore share the threshold `end - ε`, so a note on the
 * boundary between two adjacent half-open buckets belongs to exactly one — the
 * upper bucket.
 * @param noteBeats - Note position in absolute musical beats
 * @param timeRange - Parser time range with bar|beat bounds
 * @param numerator - Time signature numerator (musical beats per bar)
 * @returns True if the note is inside the range
 */
export function noteInTimeRange(
  noteBeats: number,
  timeRange: ParserTimeRange,
  numerator: number,
): boolean {
  const { start, end, endExclusive } = timeRangeBoundsInMusicalBeats(
    timeRange,
    numerator,
  );
  const pastEnd = endExclusive
    ? noteBeats >= end - SELECTOR_EPSILON
    : noteBeats > end + SELECTOR_EPSILON;

  return noteBeats >= start - SELECTOR_EPSILON && !pastEnd;
}

// --- Helpers below main exports ---

/**
 * Convert a range's bounds, warning about a beat past its bar.
 * @param timeRange - Parser time range with bar|beat bounds
 * @param numerator - Time signature numerator (musical beats per bar)
 * @returns Absolute start/end in musical beats plus the endExclusive flag
 */
function convertBounds(
  timeRange: ParserTimeRange,
  numerator: number,
): RangeBounds {
  return {
    start: barBeatToMusicalBeats(
      `${timeRange.startBar}|${timeRange.startBeat}`,
      numerator,
    ),
    end: barBeatToMusicalBeats(
      `${timeRange.endBar}|${timeRange.endBeat}`,
      numerator,
      undefined,
      true,
    ),
    endExclusive: timeRange.endExclusive === true,
  };
}
