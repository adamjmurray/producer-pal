// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { applyV0Deletions } from "#src/notation/helpers/apply-v0-deletions.ts";
import {
  DEFAULT_PROBABILITY,
  DEFAULT_TIME,
  DEFAULT_VELOCITY,
  defaultDurationMusicalBeats,
} from "#src/notation/barbeat/barbeat-config.ts";
import * as parser from "#src/notation/barbeat/parser/barbeat-parser.ts";
import { formatBarbeatSyntaxError } from "#src/notation/barbeat/parser/barbeat-syntax-error.ts";
import {
  type ASTElement,
  type PatternStream,
  type StreamPitch,
} from "#src/notation/barbeat/parser/barbeat-parser.ts";
import {
  beatPastBarMessage,
  parseBeatsPerBar,
} from "#src/notation/barbeat/time/barbeat-time.ts";
import { checkNotationLimit } from "#src/notation/helpers/notation-limit.ts";
import { type PeggySyntaxError } from "#src/notation/peggy-parser-types.ts";
import {
  emitWarning,
  emitWarningOnce,
} from "#src/shared/max/v8-max-console.ts";
import { type NoteEvent, type BarCopyNote } from "../../types.ts";
import {
  clearCarriedStreams,
  countBufferedPitches,
  extractBufferState,
  validateBufferedState,
  type InterpreterState,
} from "./helpers/interpreter-buffer-state.ts";
import {
  handleBarCopyRangeDestination,
  handleBarCopySingleDestination,
  handleClearBuffer,
  type BarCopyElement,
} from "./helpers/bar-copy-destinations.ts";
import {
  buildPitchState,
  calculatePositions,
  handlePitchEmission,
  trackForBarCopy,
} from "./helpers/pitch-emission.ts";
import {
  processDurationUpdate,
  processProbabilityUpdate,
  processVelocityRangeUpdate,
  processVelocityUpdate,
} from "./helpers/property-updates.ts";
import { acceptPitch } from "./helpers/value-clamping.ts";
import {
  buildDurationStream,
  buildProbabilityStream,
  buildVelocityStream,
} from "./helpers/value-streams.ts";

interface InterpretOptions {
  beatsPerBar?: number;
  timeSigNumerator?: number;
  timeSigDenominator?: number;
  /**
   * Notes already in the clip, placed before the string's own: bar copy can
   * copy them and `v0` can delete them, and new notes still start from the
   * defaults. The survivors come back as the same objects, so fields bar|beat
   * can't spell (mute, release velocity) are kept.
   */
  existingNotes?: NoteEvent[];
}

/**
 * Process a pitch element
 * @param element - AST element with pitch value
 * @param state - Interpreter state
 */
function processPitchElement(
  element: ASTElement,
  state: InterpreterState,
): void {
  if (!state.pitchGroupStarted) {
    startPitchGroup(state);
  }

  // Out-of-range pitch is skipped (other pitches in the same chord/group still
  // emit); range no longer aborts the parse.
  if (!acceptPitch(element.pitch as number)) {
    return;
  }

  state.currentPitches.push(buildPitchState(element.pitch as number, state));
  state.stateChangedSinceLastPitch = false;
}

/**
 * Process a pattern bracket (`[...]`), dispatching on its parameter kind. A
 * pitch stream feeds the pitch buffer; a velocity/duration/probability stream
 * becomes an active value stream that OVERRIDES the captured per-pitch value at
 * emission, cycled by its own cursor. Each stream rewinds its cursor (a new
 * bracket reassigns the parameter) and persists across separate time positions
 * until reassigned. With `@step` omitted, a duration stream also folds its
 * cycled values into the position spacing (the duration-fold; see
 * `expandRepeatPattern`).
 * @param element - AST element carrying a stream
 * @param state - Interpreter state
 * @param beatsPerBar - Beats per bar (for duration-stream bar components)
 * @param timeSigDenominator - Time signature denominator (for duration units)
 */
function processStreamElement(
  element: ASTElement,
  state: InterpreterState,
  beatsPerBar: number,
  timeSigDenominator: number | undefined,
): void {
  // stream is always defined here (checked at the dispatch); the cast documents
  // that guarantee, matching the element.pitch/element.velocity pattern.
  const stream = element.stream as PatternStream;

  switch (stream.param) {
    case "pitch":
      processPitchStreamElement(stream.values, state);
      break;
    case "velocity":
      state.currentVelocityStream = buildVelocityStream(stream.values);
      state.velocityStreamCursor = 0;
      // Keep the three velocity representations mutually exclusive, mirroring the
      // scalar/range updates that clear the stream when they set a value. A
      // stream supersedes any prior scalar or range, so drop those captured reps.
      // Defensive today (applyStreamOverrides always wins while a stream is
      // active), but it stops a stale range from leaking if that ever changes.
      state.currentVelocity = null;
      state.currentVelocityStart = null;
      state.currentVelocityEnd = null;
      break;
    case "duration":
      state.currentDurationStream = buildDurationStream(
        stream.values,
        beatsPerBar,
        timeSigDenominator,
        state.currentDuration,
      );
      state.durationStreamCursor = 0;
      break;
    case "probability":
      state.currentProbabilityStream = buildProbabilityStream(stream.values);
      state.probabilityStreamCursor = 0;
      break;
  }
}

/**
 * Start a fresh pitch group: clear the constant chord, the layered voices, and
 * the shared cursor, and reset the group flags. Shared by the bare-pitch and
 * pitch-stream paths so a group begins identically however its first pitch token
 * arrives.
 * @param state - Interpreter state
 */
function startPitchGroup(state: InterpreterState): void {
  state.currentPitches = [];
  state.currentPitchStreams = [];
  state.pitchStreamCursor = 0;
  state.pitchGroupStarted = true;
  state.pitchesEmitted = false;
  state.stateChangedAfterEmission = false;
}

/**
 * Add a pitch stream's chords as a LAYERED voice in the current group. Starts a
 * group when needed (mirror processPitchElement) so the post-stream
 * trailing-setting "has no effect" warning still fires, captures the current
 * velocity/duration/probability into each chord, and APPENDS the voice (pitch
 * brackets layer — they do not replace). Out-of-range pitches are dropped per
 * chord (matching plain pitches). The shared cursor rewinds only at group start.
 * @param values - Pitch stream chords (each a list of pitches)
 * @param state - Interpreter state
 */
function processPitchStreamElement(
  values: StreamPitch[][],
  state: InterpreterState,
): void {
  if (!state.pitchGroupStarted) {
    startPitchGroup(state);
  }

  const voice = values.map((chord) =>
    chord
      .filter((value) => acceptPitch(value.pitch))
      .map((value) => buildPitchState(value.pitch, state)),
  );

  state.currentPitchStreams.push(voice);
  state.stateChangedSinceLastPitch = false;
}

/**
 * Process a time position element
 * @param element - AST element with time position
 * @param state - Interpreter state
 * @param beatsPerBar - Beats per bar
 * @param timeSigDenominator - Time signature denominator
 * @param events - Output events array
 * @param notesByBar - Notes by bar cache
 */
function processTimePosition(
  element: ASTElement,
  state: InterpreterState,
  beatsPerBar: number,
  timeSigDenominator: number | undefined,
  events: NoteEvent[],
  notesByBar: Map<number, BarCopyNote[]>,
): void {
  const positions = calculatePositions(
    element,
    state,
    beatsPerBar,
    timeSigDenominator,
  );

  handlePitchEmission(
    positions,
    state,
    beatsPerBar,
    timeSigDenominator,
    events,
    notesByBar,
  );

  // The pitch stream PERSISTS across time positions (cross-event cursor):
  // handlePitchEmission already advanced state.pitchStreamCursor by the number
  // of emitted events, so the next position picks up where this one left off.
  // The group flags reset (a following pitch token starts a fresh group and
  // reassigns the stream); the stream itself clears only on reassignment.
  state.pitchGroupStarted = false;
  state.stateChangedSinceLastPitch = false;
  state.stateChangedAfterEmission = false;
}

/**
 * Process a single element in the main AST loop.
 * Dispatches to appropriate handler based on element type.
 * @param element - AST element to process
 * @param state - Interpreter state
 * @param beatsPerBar - Beats per bar
 * @param timeSigDenominator - Time signature denominator
 * @param notesByBar - Notes by bar cache
 * @param events - Output events array
 */
function processElementInLoop(
  element: ASTElement,
  state: InterpreterState,
  beatsPerBar: number,
  timeSigDenominator: number | undefined,
  notesByBar: Map<number, BarCopyNote[]>,
  events: NoteEvent[],
): void {
  const isRangeCopy = element.destination?.range !== undefined;

  if (isRangeCopy || element.destination?.bar !== undefined) {
    const handleBarCopy = isRangeCopy
      ? handleBarCopyRangeDestination
      : handleBarCopySingleDestination;
    const result = handleBarCopy(
      element as BarCopyElement,
      beatsPerBar,
      timeSigDenominator,
      notesByBar,
      events,
      extractBufferState(state),
    );

    if (result.currentTime) {
      state.currentTime = result.currentTime;
    }

    clearCarriedStreams(state);
  } else if (element.clearBuffer) {
    validateBufferedState(extractBufferState(state), "@clear");
    handleClearBuffer(notesByBar);
    clearCarriedStreams(state);
  } else if (element.bar !== undefined && element.beat !== undefined) {
    processTimePosition(
      element,
      state,
      beatsPerBar,
      timeSigDenominator,
      events,
      notesByBar,
    );
  } else if (element.stream !== undefined) {
    processStreamElement(element, state, beatsPerBar, timeSigDenominator);
  } else if (element.pitch !== undefined) {
    processPitchElement(element, state);
  } else if (element.velocity !== undefined) {
    processVelocityUpdate(element, state);
  } else if (
    element.velocityStart !== undefined &&
    element.velocityEnd !== undefined
  ) {
    processVelocityRangeUpdate(element, state);
  } else if (element.duration !== undefined) {
    processDurationUpdate(element, state, beatsPerBar, timeSigDenominator);
  } else if (element.probability !== undefined) {
    processProbabilityUpdate(element, state);
  }
}

/**
 * Convert bar|beat notation into note events
 * @param barBeatExpression - Bar|beat notation string
 * @param options - Interpretation options
 * @returns Array of note events
 */
export function interpretNotation(
  barBeatExpression: string,
  options: InterpretOptions = {},
): NoteEvent[] {
  const { timeSigDenominator, existingNotes = [] } = options;

  if (!barBeatExpression) {
    return [...existingNotes];
  }

  const beatsPerBar = parseBeatsPerBar(options);
  const ast = parseNotation(barBeatExpression, options);

  // Bar copy tracking: Map bar number -> array of note metadata
  const notesByBar = new Map<number, BarCopyNote[]>();
  // The string's own notes only, so the note limit doesn't count the clip's.
  const events: NoteEvent[] = [];

  for (const note of existingNotes) {
    trackForBarCopy(note, beatsPerBar, timeSigDenominator, notesByBar);
  }

  // Create state object for easier passing to helper functions
  const state: InterpreterState = {
    currentTime: DEFAULT_TIME,
    currentVelocity: DEFAULT_VELOCITY,
    currentDuration: defaultDurationMusicalBeats(timeSigDenominator),
    currentProbability: DEFAULT_PROBABILITY,
    currentVelocityStart: null,
    currentVelocityEnd: null,
    currentPitches: [],
    currentPitchStreams: [],
    pitchStreamCursor: 0,
    currentVelocityStream: null,
    velocityStreamCursor: 0,
    currentDurationStream: null,
    durationStreamCursor: 0,
    currentProbabilityStream: null,
    probabilityStreamCursor: 0,
    pitchGroupStarted: false,
    pitchesEmitted: false,
    stateChangedSinceLastPitch: false,
    stateChangedAfterEmission: false,
  };

  for (const element of ast) {
    processElementInLoop(
      element,
      state,
      beatsPerBar,
      timeSigDenominator,
      notesByBar,
      events,
    );
  }

  // Warn if pitches buffered but never emitted (includes a dangling pattern
  // bracket as a new species of un-emitted pitch state).
  const buffered = countBufferedPitches(state);

  if (buffered > 0 && !state.pitchesEmitted) {
    emitWarning(
      `${buffered} pitch(es) buffered but no time position to emit them`,
    );
  }

  warnFirstBeatPastBar(ast, beatsPerBar);

  // Apply v0 deletions as final post-processing step
  return applyV0Deletions([...existingNotes, ...events]);
}

/**
 * Parse bar|beat notation without interpreting it, so it warns nothing.
 * @param barBeatExpression - Bar|beat notation string
 * @param options - Interpretation options (the meter)
 * @returns The parsed elements
 */
export function parseNotation(
  barBeatExpression: string,
  options: InterpretOptions = {},
): ASTElement[] {
  if (!barBeatExpression) {
    return [];
  }

  let ast: ASTElement[];

  try {
    // Pass the denominator so the grammar can resolve `±n` beat offsets
    // (whole-note fractions) into musical beats during the parse, and
    // beatsPerBar so it can borrow across a bar line when a `-n` offset pulls a
    // position earlier than beat 1 (e.g. `2|1-n/12`).
    ast = parser.parse(barBeatExpression, {
      timeSigDenominator: options.timeSigDenominator,
      beatsPerBar: parseBeatsPerBar(options),
    });
  } catch (error) {
    if (error instanceof Error && error.name === "SyntaxError") {
      throw new Error(
        formatBarbeatSyntaxError(error as PeggySyntaxError, barBeatExpression),
        { cause: error },
      );
    }

    throw error;
  }

  checkExpansionCounts(ast);

  return ast;
}

// Refuse a repeat or bar range too large to expand, before any note is made.
function checkExpansionCounts(ast: ASTElement[]): void {
  for (const { beat, destination, source } of ast) {
    if (typeof beat === "object") {
      checkNotationLimit(beat.times, `Repeat x${beat.times}`);
    }

    const sourceRange = typeof source === "object" ? source.range : undefined;

    for (const range of [destination?.range, sourceRange]) {
      if (range != null) {
        const [start, end] = range;

        checkNotationLimit(end - start + 1, `Bar range ${start}-${end}`);
      }
    }
  }
}

// Warn about the first written beat past its bar, once per request however many
// clips take the string. Only a repeat's start counts: running on over the bar
// line is what repeats are for.
function warnFirstBeatPastBar(ast: ASTElement[], beatsPerBar: number): void {
  for (const { beat } of ast) {
    const written = typeof beat === "object" ? beat.start : beat;
    const message =
      written == null ? null : beatPastBarMessage(written, beatsPerBar);

    if (message != null) {
      emitWarningOnce("notes-beat-past-bar", message);

      return;
    }
  }
}
