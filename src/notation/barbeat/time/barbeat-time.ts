// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic), Claude Code (Anthropic)
// SPDX-License-Identifier: MIT

import {
  DEFAULT_BEATS_PER_BAR,
  formatModifiedNoteValue,
} from "#src/notation/barbeat/barbeat-config.ts";
import {
  formatBeatPosition,
  formatOffGridBeats,
  printedWholeBeat,
} from "#src/notation/barbeat/serializer/helpers/barbeat-serializer-fractions.ts";
import { emitWarning } from "#src/shared/max/v8-max-console.ts";

// The note-value regexes here (durationToAbletonBeats, readBarBeat,
// parseBeatValue) deliberately duplicate the note-value rules in
// barbeat-grammar.peggy and transform-grammar.peggy: Peggy can't share rules,
// and these run in per-note hot paths. Change every site and
// note-value-grammar-parity.test.ts together. (ADR-0003)

const DURATION_EPSILON = 1e-9;
const DURATION_FRACTION_TOLERANCE = 1e-6;
// How far a length may sit from a whole bar and still read as it. Unwarped audio
// lengths come back through seconds and miss by ~1e-6 beats.
const WHOLE_BAR_TOLERANCE = 0.001;

// Denominators tried (smallest first) when converting Ableton beats back to a
// whole-note fraction for a LENGTH read-back. A subset of the canonical
// NOTE_VALUE_DENOMINATORS (this surface gcd-reduces, so it omits 1/2 — reduction
// reaches them — and 40, since a length already has the lossless n<beats>/4
// off-grid escape, so quintuplet-sixteenths fall through to it). The
// note-value-denominator-parity test locks this as a subset of the canonical set.
export const DURATION_DENOMINATOR_CANDIDATES = [
  4, 8, 16, 32, 64, 128, 256, 3, 6, 12, 24, 48, 96, 5, 10, 20, 7, 14,
];

interface BeatsPerBarOptions {
  beatsPerBar?: number;
  timeSigNumerator?: number;
  timeSigDenominator?: number;
}

/**
 * Parses beatsPerBar from options, validating time signature consistency.
 * @param options - Beats per bar configuration options
 * @returns Beats per bar value
 * @throws If only one of timeSigNumerator/timeSigDenominator is specified
 */
export function parseBeatsPerBar(options: BeatsPerBarOptions = {}): number {
  const {
    beatsPerBar: beatsPerBarOption,
    timeSigNumerator,
    timeSigDenominator,
  } = options;

  if (
    (timeSigNumerator != null && timeSigDenominator == null) ||
    (timeSigDenominator != null && timeSigNumerator == null)
  ) {
    throw new Error(
      "Time signature must be specified with both numerator and denominator",
    );
  }

  return timeSigNumerator ?? beatsPerBarOption ?? DEFAULT_BEATS_PER_BAR;
}

/**
 * Split a musical-beat position into 1-based bar and beat numbers — the bar/beat
 * arithmetic, without formatting the beat field.
 *
 * Pin the bar floor at 1 so a negative position (a note before the clip start,
 * e.g. -⅓ beats) lands within bar 1 as a sub-1/negative beat rather than bar 0
 * (`0|…`, which would re-parse to a different value). This keeps negative
 * positions round-trippable through {@link barBeatToMusicalBeats}. For beats
 * >= 0 the split is the plain floor()+1 form. Shared by
 * {@link musicalBeatsToBarBeat} (which formats the beat) and the serializer's
 * `calculateBarBeat` (which needs the raw numeric split for time grouping).
 * @param musicalBeats - Position in musical beats
 * @param beatsPerBar - Beats per bar
 * @param timeSigDenominator - Time signature denominator (how the beat prints)
 * @returns 1-based bar and beat
 */
export function splitMusicalBeatsToBarBeat(
  musicalBeats: number,
  beatsPerBar: number,
  timeSigDenominator?: number,
): { bar: number; beat: number } {
  const bar = Math.max(1, Math.floor(musicalBeats / beatsPerBar) + 1);
  const beat = musicalBeats - (bar - 1) * beatsPerBar + 1;

  // A hair under a bar line prints as one beat past the bar's last: that is
  // the next bar's downbeat.
  return printedWholeBeat(beat, timeSigDenominator) === beatsPerBar + 1
    ? { bar: bar + 1, beat: 1 }
    : { bar, beat };
}

/**
 * Convert musical beats to bar|beat format.
 *
 * The beat field is serialized by {@link formatBeatPosition}, the single
 * canonical formatter shared with the note serializer: an integer or dyadic
 * sub-beat renders as a plain decimal (`1|2`, `1|1.5`), while a non-dyadic
 * (tuplet) position renders as an exact `base±n<fraction>` note-value offset
 * (`1|1+n/12` = beat 1 + an eighth triplet) so it round-trips losslessly —
 * `toFixed(3)` would round `1/3` to `0.333` and break the round-trip. The
 * offset's note-value unit is `timeSigDenominator`-relative, so it must be
 * threaded through (it defaults to 4 — quarter-note beats — when omitted).
 * @param beats - Number of musical beats
 * @param beatsPerBar - Beats per bar
 * @param timeSigDenominator - Time signature denominator (the `±n` offset unit)
 * @returns Formatted bar|beat string
 */
export function musicalBeatsToBarBeat(
  beats: number,
  beatsPerBar: number,
  timeSigDenominator?: number,
): string {
  const { bar, beat } = splitMusicalBeatsToBarBeat(
    beats,
    beatsPerBar,
    timeSigDenominator,
  );

  return `${bar}|${formatBeatPosition(beat, timeSigDenominator)}`;
}

/**
 * Convert bar|beat format to beats. The beat field is a 1-based grid beat,
 * optionally a decimal (`2|3.5`) or displaced by an absolute note-value offset
 * (`1|1+n/12` = beat 1 + an eighth triplet, `2|2-n/24`). A `-n` offset may pull
 * the position before its bar's downbeat (`2|1-n/12`); the bar is borrowed
 * automatically. A position before `1|1` resolves to negative time (a note
 * before the clip start) — allowed, never throws. Bare fractions (`4/3`) and
 * bar-relative mixed numbers (`1+1/3`) are not accepted — note values wear the
 * `n` sigil everywhere.
 * @param barBeat - Bar|beat string like "1|2", "2|3.5", "1|1+n/12", or "1|1.5+n/4"
 * @param beatsPerBar - Beats per bar
 * @param timeSigDenominator - Time signature denominator (for the `±n` offset unit)
 * @param isRangeEnd - True for a range's end bound, where the next bar's downbeat is fine
 * @returns Number of beats
 */
export function barBeatToMusicalBeats(
  barBeat: string,
  beatsPerBar: number,
  timeSigDenominator?: number,
  isRangeEnd = false,
): number {
  const { bar, beat } = readBarBeat(barBeat, timeSigDenominator);

  const pastBar = beatPastBarMessage(beat, beatsPerBar, isRangeEnd);

  if (pastBar != null) {
    emitWarning(pastBar);
  }

  // A `-n` offset (or an explicit position below 1|1) may resolve to negative
  // time. This is allowed and never throws — Live accepts notes before the clip
  // start. The formula borrows from the bar automatically (`2|1-n/12` → 3⅔ in
  // 4/4; `1|1-n/12` → -⅓). Authoring warns once at interpret time; this
  // low-level conversion stays otherwise silent because it runs per-note in
  // transform timeRange checks (a warning here would spam).
  return (bar - 1) * beatsPerBar + (beat - 1);
}

/**
 * What to say about a written beat that runs past its bar. Beats are 1-based,
 * so beatsPerBar + 1 is the next bar's downbeat: a mistake where something
 * starts, but the usual way to write where a range ends.
 * @param beat - The 1-based beat as written
 * @param beatsPerBar - Beats per bar
 * @param isRangeEnd - True for a range's end bound
 * @returns The warning text, or null when the beat is fine
 */
export function beatPastBarMessage(
  beat: number,
  beatsPerBar: number,
  isRangeEnd = false,
): string | null {
  const nextDownbeat = beatsPerBar + 1;
  const isPast = isRangeEnd ? beat > nextDownbeat : beat >= nextDownbeat;

  return isPast
    ? `Beat ${beat} exceeds the bar (beatsPerBar=${beatsPerBar}); it will land in a later bar — did you mean a higher bar number?`
    : null;
}

/**
 * Read a bar|beat string's bar and beat, without the meter: this throws for any
 * malformed string, but doesn't warn about a beat past the bar.
 * @param barBeat - Bar|beat string like "1|2", "2|3.5" or "1|1+n/12"
 * @param timeSigDenominator - Time signature denominator (for the `±n` offset unit)
 * @returns The bar, and the 1-based beat within it
 */
export function readBarBeat(
  barBeat: string,
  timeSigDenominator?: number,
): { bar: number; beat: number } {
  // Beat base is an integer or decimal grid beat, optionally displaced by a
  // `±n<frac>` note-value offset. The base group carries an optional `.\d*` so
  // a decimal beat can also take an offset (`1|1.5+n/4`); the offset suffix is
  // its own optional group. Kept in parity with parseBeatValue below.
  const match = barBeat.match(
    /^(-?\d+)\|((-?\d+(?:\.\d*)?)(?:[+-]n(?:\d+\.\d*|\d*)\/(?:0|[1-9]\d*)[dt]?)?)$/,
  );

  if (!match) {
    throw new Error(
      `Invalid bar|beat format: "${barBeat}". Expected "{int}|{beat}" like "1|2" or "2|3.5", or a note-value offset like "1|1+n/12" (beat 1 + an eighth triplet) or "2|2-n/24"`,
    );
  }

  return {
    bar: Number.parseInt(match[1] as string),
    beat: parseBeatValue(match[2] as string, barBeat, timeSigDenominator),
  };
}

/**
 * Convert time signature to Ableton beats (quarter notes) per bar
 * @param timeSigNumerator - Time signature numerator
 * @param timeSigDenominator - Time signature denominator
 * @returns Ableton beats per bar
 */
export function timeSigToAbletonBeatsPerBar(
  timeSigNumerator: number,
  timeSigDenominator: number,
): number {
  return (timeSigNumerator * 4) / timeSigDenominator;
}

/**
 * Convert Ableton beats (quarter notes) to bar|beat format using musical beats
 * @param abletonBeats - Ableton beats (quarter notes)
 * @param timeSigNumerator - Time signature numerator
 * @param timeSigDenominator - Time signature denominator
 * @returns Formatted bar|beat string
 */
export function abletonBeatsToBarBeat(
  abletonBeats: number,
  timeSigNumerator: number,
  timeSigDenominator: number,
): string {
  const musicalBeatsPerBar = timeSigNumerator;
  const musicalBeats = abletonBeats * (timeSigDenominator / 4);

  return musicalBeatsToBarBeat(
    musicalBeats,
    musicalBeatsPerBar,
    timeSigDenominator,
  );
}

/**
 * Convert bar|beat format to Ableton beats (quarter notes) using musical beats
 * @param barBeat - Bar|beat string
 * @param timeSigNumerator - Time signature numerator
 * @param timeSigDenominator - Time signature denominator
 * @returns Ableton beats (quarter notes)
 */
export function barBeatToAbletonBeats(
  barBeat: string,
  timeSigNumerator: number,
  timeSigDenominator: number,
): number {
  const musicalBeatsPerBar = timeSigNumerator;
  const musicalBeats = barBeatToMusicalBeats(
    barBeat,
    musicalBeatsPerBar,
    timeSigDenominator,
  );

  return musicalBeats * (4 / timeSigDenominator);
}

/**
 * Validate a STANDALONE bar|beat POSITION field (create-clip start/firstStart/
 * arrangementStart, locator time, playback loop start/end) so it rejects the
 * same 1-indexing mistakes the `notes` grammar rejects with a targeted steer.
 *
 * The low-level {@link barBeatToMusicalBeats} / {@link barBeatToAbletonBeats}
 * conversions are intentionally never-throw (they allow negative time so pickups
 * like `1|1-n/4` resolve before the origin, and run per-note in transform
 * timeRange checks where a throw would spam). That leniency silently accepted
 * 0-indexed / zero-bar / negative-bar / leading-zero positions (`1|0` → -1,
 * `0|1` → -4, `1|01` → 0) at these standalone fields — inconsistent with the
 * notes grammar, which throws `badZeroBeat` for the same strings. This thin
 * boundary validator restores parity: it throws the IDENTICAL 1-indexing message
 * for any position the notes grammar would reject with that steer, while letting
 * everything the grammar accepts (including `-n` pickups) pass through.
 *
 * The accept/reject set mirrors the barbeat grammar exactly:
 *  - bar must be `[1-9][0-9]*` (grammar `oneOrMoreInt`): a bar < 1 or with a
 *    leading zero (`0|1`, `01|1`) is rejected.
 *  - the integer part of the beat literal must be 1-indexed: a beat literal that
 *    starts with `0` (`1|0`, `1|01`, `1|007`, `1|0.5`) is the grammar's
 *    `badZeroBeat` mistake. A `-n` PICKUP keeps the beat literal at 1
 *    (`1|1-n/4`) and stays valid.
 *
 * Does NOT throw for an unparseable/empty string — callers already guard
 * `!= null`, and the subsequent {@link barBeatToAbletonBeats} call raises its own
 * format error for genuinely malformed input. This validator's sole job is the
 * 1-indexing steer.
 * @param barBeat - Standalone bar|beat position string
 * @throws With the `notes` grammar's 1-indexing message when the position is
 *   0-indexed / zero-bar / negative-bar / leading-zero
 */
export function validateBarBeatPosition(barBeat: string): void {
  // Same regex shape as readBarBeat: capture the bar literal and the
  // raw beat literal (the integer/decimal base, before any `±n` offset). Keep in
  // parity with that regex — only the OUTER structure matters here; the offset
  // suffix is allowed but not inspected (a pickup keeps a valid base).
  const match = barBeat.match(
    /^(-?\d+)\|((-?\d+(?:\.\d*)?)(?:[+-]n(?:\d+\.\d*|\d*)\/(?:0|[1-9]\d*)[dt]?)?)$/,
  );

  // Not a recognizable bar|beat shape: leave it to barBeatToAbletonBeats's own
  // format error (this validator only owns the 1-indexing steer).
  if (!match) {
    return;
  }

  const barLiteral = match[1] as string;
  const beatBaseLiteral = match[3] as string;
  const bar = Number.parseInt(barLiteral);

  // Bar is grammar `oneOrMoreInt` = [1-9][0-9]*: reject bar < 1 (zero/negative)
  // or a leading-zero bar (`01|1`). Bars are 1-indexed for the same reason beats
  // are; reuse the 1-indexing steer, naming the bar that is at fault.
  const barHasLeadingZero = /^0\d/.test(barLiteral);

  if (bar < 1 || barHasLeadingZero) {
    throw new Error(
      `bars are 1-indexed: the first bar is bar 1 (e.g. 1|1). Got bar ${barLiteral}.`,
    );
  }

  // Beat is `badZeroBeat` = "0" [0-9]* ("." [0-9]*)?: the literal starts with a
  // `0` (`1|0`, `1|01`, `1|007`, `1|0.5`). A literal negative beat (`1|-1`) is
  // also rejected by the notes grammar (a sub-downbeat position is only the `-n`
  // offset form, which keeps the base at 1). A 1-9 lead (or a `-n` pickup) is
  // valid. Word-for-word the grammar's badZeroBeat steer.
  if (beatBaseLiteral.startsWith("0") || beatBaseLiteral.startsWith("-")) {
    throw new Error(
      `beats are 1-indexed: the downbeat is beat 1 (e.g. 1|1); for a pickup before it, offset from beat 1 (e.g. 1|1-n/4). Got beat ${beatBaseLiteral.replace(/\.$/, "")}.`,
    );
  }
}

/**
 * Convert Ableton beats (quarter notes) to a duration string in the unified
 * duration grammar. Note-value fractions are whole-note based and carry the `n`
 * prefix (`n/4` = quarter, `n/8` = eighth, `n/12` = eighth triplet; numerator
 * omitted when 1). The bar component is meter-aware and never wears an `n`.
 *
 * This function is **total**: it never throws for a length/duration value. A
 * negative value (which a transform can produce before its own clamp catches
 * it) warns and is treated as 0 rather than throwing.
 * On-grid values get an exact note-value spelling; off-grid values (no clean
 * note-value fraction at any canonical denominator — most often a *measured*
 * sample-derived length, but any computed off-grid beat count too) fall back to
 * a decimal-numerator note value pinned to `/4` (`n<beats>/4`), where the
 * numerator reads directly as the beat count (`n1.9638/4` == 1.9638 Ableton
 * beats). This keeps the off-grid escape under the `n` sigil and round-trips
 * back through `durationToAbletonBeats`. The same escape (via the shared
 * `formatOffGridBeats`) spells off-grid note durations, `@step` intervals, and
 * pre-downbeat positions — the widened note-value grammars accept it everywhere.
 *
 * Output shapes:
 *  - `0bar` (zero duration)
 *  - `<count>bar` (multiple of one bar)
 *  - `n<fraction>` (sub-bar, e.g. `n/4`)
 *  - `<count>bar+n<fraction>` (mixed, e.g. `1bar+n/4`)
 *  - `n<beats>/4` (off-grid, e.g. `n1.9638/4`) — the whole value as a
 *    decimal-numerator note value, fixed precision
 * @param abletonBeats - Ableton beats (quarter notes)
 * @param timeSigNumerator - Time signature numerator
 * @param timeSigDenominator - Time signature denominator
 * @returns Formatted duration string
 */
export function abletonBeatsToDuration(
  abletonBeats: number,
  timeSigNumerator: number,
  timeSigDenominator: number,
): string {
  if (abletonBeats < 0) {
    emitWarning(
      `duration cannot be negative, got ${abletonBeats}; clamped to 0`,
    );
    abletonBeats = 0;
  }

  const abletonBeatsPerBar = timeSigToAbletonBeatsPerBar(
    timeSigNumerator,
    timeSigDenominator,
  );

  const nearestBars = Math.round(abletonBeats / abletonBeatsPerBar);

  if (
    nearestBars > 0 &&
    Math.abs(abletonBeats - nearestBars * abletonBeatsPerBar) <
      WHOLE_BAR_TOLERANCE
  ) {
    return `${nearestBars}bar`;
  }

  const bars = Math.floor(abletonBeats / abletonBeatsPerBar + DURATION_EPSILON);
  const remaining = abletonBeats - bars * abletonBeatsPerBar;

  if (Math.abs(remaining) < DURATION_EPSILON) {
    return `${bars}bar`;
  }

  // Prefer dotted/triplet sugar (`n/4d`, `n/8t`) for the sub-bar remainder, same as
  // the note-duration serializer. remaining/4 = whole-note fraction (1 whole note =
  // 4 quarters); this runs before the plain reduction below.
  const modified = formatModifiedNoteValue(remaining / 4);

  if (modified != null) {
    return bars > 0 ? `${bars}bar+n${modified}` : `n${modified}`;
  }

  const frac = abletonBeatsToWholeNoteFraction(remaining);

  if (frac == null) {
    // Off-grid length (no exact note-value fraction; typically sample-derived).
    // Spell the whole value as a decimal-numerator note value pinned to `/4`
    // (`n<beats>/4` == <beats> Ableton beats, since `n<x>/4` = x quarters),
    // keeping the escape under the `n` sigil so the duration vocabulary stays
    // uniform — never a bare number. The `/4` denominator makes the numerator
    // read directly as the beat count.
    return `n${formatOffGridBeats(abletonBeats)}/4`;
  }

  // Canonical note-value spelling: `n` prefix, numerator omitted when 1.
  const fracStr =
    frac.numerator === 1
      ? `n/${frac.denominator}`
      : `n${frac.numerator}/${frac.denominator}`;

  return bars > 0 ? `${bars}bar+${fracStr}` : fracStr;
}

/**
 * Convert a duration string to Ableton beats (quarter notes).
 *
 * Accepted shapes:
 *  - `<count>bar` — N bars (meter-aware; `bar` is its own type marker)
 *  - `n<fraction>` — note value. The numerator may be an integer (`n3/8` = three
 *    eighths; defaults to 1, so `n/4` == `n1/4`) or a decimal (`n1.9638/4` =
 *    1.9638 quarters), the off-grid escape `abletonBeatsToDuration` emits.
 *  - `<count>bar±n<fraction>` — bars plus or minus a sub-bar note value (e.g.
 *    `1bar+n/4`, or `1bar-n/16` = "almost a full bar"); the tail numerator may
 *    likewise be a decimal.
 *
 * Bare numbers (`5`, `1.9638`) and bare *fractions* (`1/4`) are both rejected: a
 * duration is always a bar count or an `n`-prefixed note value, never a bare
 * scalar. (A bare fraction would read as beats — transforms-as-arithmetic — not
 * a note value; the `n` prefix keeps "note value" unambiguous on every surface.)
 * Off-grid lengths use the decimal-numerator escape `n<beats>/4` that
 * `abletonBeatsToDuration` emits, so round-trips need no bare-number support.
 * @param duration - Duration string
 * @param timeSigNumerator - Time signature numerator
 * @param timeSigDenominator - Time signature denominator
 * @returns Ableton beats (quarter notes)
 */
export function durationToAbletonBeats(
  duration: string,
  timeSigNumerator: number,
  timeSigDenominator: number,
): number {
  // Numerator may be empty (→ 1), an integer, or a decimal (the `n<beats>/4`
  // off-grid escape, e.g. `n1.9638/4`). Denominator is a no-leading-zero integer
  // (`0|[1-9]\d*`): a lone `0` flows to the division-by-zero guard, while `08`
  // (leading zero) is rejected outright, matching the peggy grammars' denominator
  // (`[1-9][0-9]*`). The bar count uses the SAME no-leading-zero shape
  // (`0|[1-9]\d*`): a lone `0bar` parses to 0 (documented intentional — the
  // length serializer emits `0bar` for a zero-length clip, never re-parsed by
  // Peggy), while a leading-zero count (`01bar`, `007bar`) is rejected outright,
  // matching the grammars' bar count (`oneOrMoreInt = [1-9][0-9]*`). A plural
  // `bars` (`2bars`) is an accepted tolerance alias (`bars?`), matching the
  // grammars; output stays `bar`. The mixed tail carries a SIGN (`([+-])n…`):
  // `1bar-n/16` is "almost a full bar". A leading sign group shifts the capture
  // indices read below.
  // Bare-count `n<count>bar` (`n1bar`, `n4bar`) is an accepted alias of
  // `<count>bar` (untaught tolerance, ADR-0018), matched as its own alternative
  // (group 9) so the group numbering below is untouched. Its count is `[1-9]\d*`
  // like the grammars' — no `n0bar` exception, unlike `0bar`.
  const match = duration.match(
    /^(?:(0|[1-9]\d*)bars?(?:([+-])n(\d+\.\d*|\d*)\/(0|[1-9]\d*)([dt]?))?|n(\d+\.\d*|\d*)\/(0|[1-9]\d*)([dt]?)|n([1-9]\d*)bars?)$/,
  );

  if (!match) {
    // `n`-prefixed FRACTION bar duration (`n/1bar`, `n3/4bar`): a category error
    // models reach for — the `n` sigil marks a note-value fraction, and a bar
    // count can't be guessed from one. Mirrors the badBarDuration rule in both
    // grammars.
    const barNFraction = duration.match(/^n(\d*)\/(\d+)bars?$/);

    if (barNFraction) {
      throw new Error(
        `"${duration}" is invalid: an n fraction and a bar count are different things — write n${barNFraction[1]}/${barNFraction[2]} for a note value, or <count>bar (e.g. 4bar) for bars, not combined.`,
      );
    }

    throw new Error(
      `Invalid duration format: "${duration}". Expected "<count>bar" (e.g. "4bar"), "n<fraction>" (e.g. "n/4", "n1/4", or off-grid "n1.9638/4"), or "<count>bar±n<fraction>" (e.g. "1bar+n/4", "1bar-n/16"). Note values require the "n" prefix; a bare number or bare fraction is not a duration.`,
    );
  }

  const bars =
    match[1] != null
      ? Number.parseInt(match[1])
      : match[9] != null
        ? Number.parseInt(match[9])
        : 0;
  const divisionByZero = `Invalid duration: division by zero in "${duration}"`;
  // Whole-note fraction → quarter notes (Ableton beats), so scale = 4. The tail
  // is absent for a pure `<count>bar` (fractionBeats stays 0).
  let fractionBeats = 0;

  if (match[4] != null) {
    // <count>bar±n<fraction> mixed form (sign in match[2], numerator in match[3],
    // denominator in match[4], optional d/t suffix in match[5]). A minus tail
    // subtracts the note value from the bar component, so `1bar-n/16` resolves to
    // "almost a full bar"; a `d`/`t` suffix scales the note value (`1bar+n/4d`).
    fractionBeats = noteValueFractionToBeats(
      match[3] as string,
      match[4],
      4,
      divisionByZero,
      match[5],
    );

    if (match[2] === "-") {
      fractionBeats = -fractionBeats;
    }
  } else if (match[7] != null) {
    // n<fraction> only (numerator in match[6], denominator in match[7], optional
    // d/t suffix in match[8]).
    fractionBeats = noteValueFractionToBeats(
      match[6] as string,
      match[7],
      4,
      divisionByZero,
      match[8],
    );
  }

  const abletonBeatsPerBar = timeSigToAbletonBeatsPerBar(
    timeSigNumerator,
    timeSigDenominator,
  );

  return bars * abletonBeatsPerBar + fractionBeats;
}

/**
 * Parse a beat value string: a plain integer/decimal grid beat, or an
 * integer-or-decimal grid beat displaced by a `±n<fraction>` note-value offset
 * (`1+n/12`, `2-n1/24`, `1.5+n/4`). The offset fraction is whole-note based; the
 * denominator converts it to musical beats. Callers pre-validate the string
 * shape with a regex.
 * @param beatsStr - Beat value string
 * @param context - Original string for error messages
 * @param timeSigDenominator - Time signature denominator (for the offset unit)
 * @returns Parsed beat value
 */
function parseBeatValue(
  beatsStr: string,
  context: string,
  timeSigDenominator: number | undefined,
): number {
  // Grid beat ± a note-value offset: `1+n/12`, `2-n1/24` (numerator omitted = 1),
  // `1.5+n/4` (decimal base), or the off-grid escape `1-n0.7/4` (decimal
  // numerator). The base carries an optional `.\d*`; the denominator is a
  // no-leading-zero integer (`0|[1-9]\d*`); a lone `0` reaches the division-by-
  // zero guard. Kept consistent with the outer readBarBeat regex so a denom
  // the outer accepts never silently mis-parses here.
  const offsetMatch = beatsStr.match(
    /^(-?\d+(?:\.\d*)?)([+-])n(\d+\.\d*|\d*)\/(0|[1-9]\d*)([dt]?)$/,
  );

  if (offsetMatch) {
    const base = Number.parseFloat(offsetMatch[1] as string);
    const sign = offsetMatch[2];
    // Whole-note fraction → musical beats, so scale = timeSigDenominator. A `d`/`t`
    // suffix (offsetMatch[5]) scales the offset note value (`1|1+n/8t`).
    const offsetBeats = noteValueFractionToBeats(
      offsetMatch[3] as string,
      offsetMatch[4] as string,
      timeSigDenominator ?? 4,
      `Invalid bar|beat format: division by zero in "${context}"`,
      offsetMatch[5],
    );

    return sign === "+" ? base + offsetBeats : base - offsetBeats;
  }

  // Plain integer or decimal grid beat.
  return Number.parseFloat(beatsStr);
}

/**
 * Interpret a note-value fraction — the numerator/denominator captured by the
 * duration (`durationToAbletonBeats`) and `±n`-offset (`parseBeatValue`) regexes
 * — and scale it into the caller's beat unit. This is the single place the
 * note-value-fraction arithmetic lives, shared by both regex parsers in this
 * file. The two Peggy grammars (`barbeat`/`transform`) carry their own lexer
 * copies — Peggy cannot import — and are pinned to this same language by the
 * cross-site parity test (`note-value-grammar-parity.test.ts`).
 *
 * An empty numerator means 1 (`n/4` == `n1/4`). `parseFloat` also accepts the
 * decimal numerator of the off-grid duration escape (`n1.9638/4`); the regexes
 * gate which surfaces admit a decimal (duration only). An optional `d`/`t`
 * modifier scales the note value: `d` = dotted (×3/2), `t` = triplet (×2/3); any
 * other value (including "" / undefined) is a no-op.
 * @param numeratorStr - Numerator capture ("" → 1)
 * @param denominatorStr - Denominator capture
 * @param scale - Whole-note→beat factor: 4 for Ableton beats, or the time-sig
 *   denominator for musical beats
 * @param divisionByZeroError - Message to throw when the denominator is 0
 * @param modifier - Optional note-value modifier: "d" dotted (×3/2), "t" triplet
 *   (×2/3); "" / undefined = plain
 * @returns The fraction scaled into the caller's beat unit
 */
function noteValueFractionToBeats(
  numeratorStr: string,
  denominatorStr: string,
  scale: number,
  divisionByZeroError: string,
  modifier?: string,
): number {
  const numerator = numeratorStr === "" ? 1 : Number.parseFloat(numeratorStr);
  const denominator = Number.parseInt(denominatorStr);

  if (denominator === 0) {
    throw new Error(divisionByZeroError);
  }

  const modFactor = modifier === "d" ? 3 / 2 : modifier === "t" ? 2 / 3 : 1;

  return (numerator / denominator) * modFactor * scale;
}

/**
 * Express remaining Ableton beats as a reduced whole-note fraction.
 * Returns null when no candidate denominator yields a near-integer numerator.
 * @param abletonBeats - Sub-bar Ableton beats (quarter notes)
 * @returns Reduced fraction or null
 */
function abletonBeatsToWholeNoteFraction(
  abletonBeats: number,
): { numerator: number; denominator: number } | null {
  // Whole-note fraction = abletonBeats / 4 (since 1 whole note = 4 quarters)
  const target = abletonBeats / 4;

  for (const denominator of DURATION_DENOMINATOR_CANDIDATES) {
    const scaled = target * denominator;
    const rounded = Math.round(scaled);

    if (
      Math.abs(scaled - rounded) < DURATION_FRACTION_TOLERANCE &&
      rounded > 0
    ) {
      const divisor = gcd(rounded, denominator);

      return {
        numerator: rounded / divisor,
        denominator: denominator / divisor,
      };
    }
  }

  return null;
}

/**
 * Greatest common divisor.
 * @param a - First integer
 * @param b - Second integer
 * @returns GCD of |a| and |b|
 */
function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);

  while (y !== 0) {
    [x, y] = [y, x % y];
  }

  return x;
}
