// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { type NoteEvent } from "#src/notation/types.ts";
import {
  DEFAULT_PROBABILITY,
  DEFAULT_VELOCITY_DEVIATION,
  musicalBeatsToWholeNoteFraction,
} from "../../barbeat-config.ts";
import {
  formatAbsoluteDuration,
  formatBeatPosition,
} from "./barbeat-serializer-fractions.ts";
import {
  durationToAbletonBeats,
  readBarBeat,
} from "../../time/barbeat-time.ts";
import {
  calculateBarBeat,
  type FormatConfig,
} from "./barbeat-serializer-grouping.ts";
import {
  createInitialState,
  emitStateChanges,
  pitchName,
} from "./barbeat-serializer-state.ts";

/** A beat position with bar and beat components */
interface Position {
  bar: number;
  beat: number;
}

/** A run of notes with identical state (velocity, duration, probability) */
interface StateRun {
  notes: NoteEvent[];
  positions: Position[];
}

/**
 * Format notes in drum mode — grouped by pitch with repeat pattern detection.
 * Each drum pad gets its own section with all beat positions.
 * @param sortedNotes - Notes sorted by start_time
 * @param config - Format configuration
 * @returns Compact drum notation string
 */
export function formatDrumNotation(
  sortedNotes: NoteEvent[],
  config: FormatConfig,
): string {
  const pitchGroups = groupByPitch(sortedNotes);
  const state = createInitialState();
  const lines: string[] = [];

  for (const { pitch, notes } of pitchGroups) {
    const positions = notes.map((n) =>
      calculateBarBeat(
        n.start_time,
        config.beatsPerBar,
        config.timeSigDenominator,
      ),
    );
    const runs = splitIntoStateRuns(notes, positions);
    const elements: string[] = [];

    for (const run of runs) {
      emitStateChanges(
        run.notes[0] as NoteEvent,
        state,
        elements,
        config.timeSigDenominator,
      );
      elements.push(pitchName(pitch));
      elements.push(
        ...formatPositions(
          run.positions,
          state.duration,
          config.beatsPerBar,
          config.timeSigDenominator,
        ),
      );
    }

    // One drum pad per line. State (velocity/duration) carries across lines —
    // newlines are whitespace to the parser — so a pad only re-emits v/n on
    // change, exactly like the regular per-batch path.
    lines.push(elements.join(" "));
  }

  return lines.join("\n");
}

/**
 * Group notes by pitch, ordered by first occurrence of each pitch
 * @param sortedNotes - Notes sorted by start_time
 * @returns Pitch groups in order of first appearance
 */
function groupByPitch(
  sortedNotes: NoteEvent[],
): Array<{ pitch: number; notes: NoteEvent[] }> {
  const map = new Map<number, NoteEvent[]>();

  for (const note of sortedNotes) {
    const existing = map.get(note.pitch);

    if (existing) {
      existing.push(note);
    } else {
      map.set(note.pitch, [note]);
    }
  }

  return [...map.entries()].map(([pitch, notes]) => ({ pitch, notes }));
}

/**
 * Split a pitch group into runs of notes with identical state.
 * Notes within a run share velocity, velocity_deviation, duration, and probability.
 * @param notes - Notes for one pitch
 * @param positions - Corresponding bar|beat positions
 * @returns Array of state runs
 */
function splitIntoStateRuns(
  notes: NoteEvent[],
  positions: Position[],
): StateRun[] {
  const runs: StateRun[] = [];
  let runStart = 0;

  for (let i = 1; i <= notes.length; i++) {
    if (
      i === notes.length ||
      !sameState(notes[runStart] as NoteEvent, notes[i] as NoteEvent)
    ) {
      runs.push({
        notes: notes.slice(runStart, i),
        positions: positions.slice(runStart, i),
      });
      runStart = i;
    }
  }

  return runs;
}

/**
 * Check if two notes have identical state (velocity, duration, probability)
 * @param a - First note
 * @param b - Second note
 * @returns True if states match
 */
function sameState(a: NoteEvent, b: NoteEvent): boolean {
  return (
    Math.round(a.velocity) === Math.round(b.velocity) &&
    Math.round(a.velocity_deviation ?? DEFAULT_VELOCITY_DEVIATION) ===
      Math.round(b.velocity_deviation ?? DEFAULT_VELOCITY_DEVIATION) &&
    Math.abs(a.duration - b.duration) <= 0.001 &&
    Math.abs(
      (a.probability ?? DEFAULT_PROBABILITY) -
        (b.probability ?? DEFAULT_PROBABILITY),
    ) <= 0.001
  );
}

/**
 * Format beat positions, using repeat patterns when shorter.
 * Groups positions by bar for comma merging, then checks for repeat patterns.
 * @param positions - Bar|beat positions to format
 * @param currentDuration - Current duration state in musical beats (for step omission)
 * @param beatsPerBar - Beats per bar for absolute beat calculation
 * @param timeSigDenominator - Time signature denominator (for step fraction conversion)
 * @returns Formatted position strings
 */
function formatPositions(
  positions: Position[],
  currentDuration: number,
  beatsPerBar: number,
  timeSigDenominator: number | undefined,
): string[] {
  const repeat = detectRepeatPattern(
    positions,
    currentDuration,
    beatsPerBar,
    timeSigDenominator,
  );

  if (repeat) {
    return [repeat];
  }

  return formatBarBeatPositions(positions, timeSigDenominator);
}

// Most a note may sit from its repeat slot (beats); the read-back re-parses
// within this.
const REPEAT_POSITION_TOLERANCE = 0.001;

// An explicit `@step` is dropped when the step is this close to the current
// duration (the repeat then steps by the duration).
const STEP_OMIT_TOLERANCE = 0.001;

/** A step as it will be written, and the beats it re-parses to. */
interface EmittedStep {
  /** Step as an absolute fraction string (e.g., "/4"), "@n" not included. */
  str: string;
  /** What the string re-parses to, in musical beats. */
  beats: number;
  /** True when `@step` is left out and the repeat steps by the duration. */
  omitted: boolean;
}

/**
 * Detect an evenly-spaced repeat pattern in positions (3+ required) and format
 * it. Used only when every note re-parses within tolerance of its slot, using
 * the start and step as they are written (rounded), not the raw values.
 * @param positions - Bar|beat positions
 * @param currentDuration - Current duration in musical beats (a step this close is omitted)
 * @param beatsPerBar - Beats per bar
 * @param timeSigDenominator - Time signature denominator (for step fraction conversion)
 * @returns Repeat string like "1|1x8@n/2", or null to list the positions
 */
function detectRepeatPattern(
  positions: Position[],
  currentDuration: number,
  beatsPerBar: number,
  timeSigDenominator: number | undefined,
): string | null {
  if (positions.length < 3) {
    return null;
  }

  const absolutes = positions.map(
    (p) => (p.bar - 1) * beatsPerBar + (p.beat - 1),
  );
  const first = absolutes[0] as number;
  const mean = ((absolutes.at(-1) as number) - first) / (absolutes.length - 1);

  if (mean <= 0) {
    return null;
  }

  const startStr = `${(positions[0] as Position).bar}|${formatBeatPosition((positions[0] as Position).beat, timeSigDenominator)}`;
  const start = readStartBeats(startStr, beatsPerBar, timeSigDenominator);
  const candidates: EmittedStep[] = [];

  if (Math.abs(mean - currentDuration) <= STEP_OMIT_TOLERANCE) {
    candidates.push(emittedStep(currentDuration, true, timeSigDenominator));
  }

  candidates.push(emittedStep(mean, false, timeSigDenominator));

  const listLength = formatBarBeatPositions(positions, timeSigDenominator).join(
    " ",
  ).length;

  for (const step of candidates) {
    if (!allWithinTolerance(absolutes, start, step.beats)) {
      continue;
    }

    // Use the repeat form only when it is actually shorter than listing
    // (bar|beatx{count}@n{step}; the "@n" sigil is 2 chars).
    const length =
      startStr.length +
      1 +
      positions.length.toString().length +
      2 +
      step.str.length;

    if (length >= listLength) {
      return null;
    }

    const suffix = step.omitted ? "" : `@n${step.str}`;

    return `${startStr}x${positions.length}${suffix}`;
  }

  return null;
}

// Spell a step and read back the beats that spelling means.
function emittedStep(
  beats: number,
  omitted: boolean,
  timeSigDenominator: number | undefined,
): EmittedStep {
  const str = formatAbsoluteDuration(
    musicalBeatsToWholeNoteFraction(beats, timeSigDenominator),
  );
  const quarters = durationToAbletonBeats(`n${str}`, 4, 4);

  return {
    str,
    beats: (quarters * (timeSigDenominator ?? 4)) / 4,
    omitted,
  };
}

// The beats a written start position (`bar|beat`) re-parses to.
function readStartBeats(
  startStr: string,
  beatsPerBar: number,
  timeSigDenominator: number | undefined,
): number {
  const { bar, beat } = readBarBeat(startStr, timeSigDenominator);

  return (bar - 1) * beatsPerBar + (beat - 1);
}

function allWithinTolerance(
  absolutes: number[],
  start: number,
  step: number,
): boolean {
  return absolutes.every(
    (abs, i) => Math.abs(abs - (start + i * step)) <= REPEAT_POSITION_TOLERANCE,
  );
}

/**
 * Format positions as bar|beat groups with comma merging within bars
 * @param positions - Bar|beat positions, at least one
 * @param timeSigDenominator - Time signature denominator (for the offset unit)
 * @returns Formatted position strings
 */
function formatBarBeatPositions(
  positions: Position[],
  timeSigDenominator: number | undefined,
): string[] {
  const result: string[] = [];
  let currentBar = -1;
  let currentBeats: string[] = [];

  for (const pos of positions) {
    if (pos.bar !== currentBar) {
      if (currentBeats.length > 0) {
        result.push(`${currentBar}|${currentBeats.join(",")}`);
      }

      currentBar = pos.bar;
      currentBeats = [formatBeatPosition(pos.beat, timeSigDenominator)];
    } else {
      currentBeats.push(formatBeatPosition(pos.beat, timeSigDenominator));
    }
  }

  result.push(`${currentBar}|${currentBeats.join(",")}`);

  return result;
}
