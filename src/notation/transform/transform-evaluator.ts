// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { dedupeNotesKeepingLast } from "#src/notation/helpers/note-sort.ts";
import { type PeggySyntaxError } from "#src/notation/peggy-parser-types.ts";
import { errorMessage } from "#src/shared/error-message.ts";
import { clipDetail } from "./transform-warning-label.ts";
import { type NoteEvent } from "../types.ts";
import { formatTransformSyntaxError } from "./parser/transform-syntax-error.ts";
import { applyTransformResult } from "./helpers/apply-transform-result.ts";
import {
  buildNoteContext,
  selectAssignmentNotes,
} from "./helpers/assignment-note-selection.ts";
import { warnShortRamp } from "./helpers/assignment-warnings.ts";
import {
  arrangementOrigin,
  buildNoteProperties,
} from "./helpers/note-properties.ts";
import { timeRangeBoundsInMusicalBeats } from "./helpers/time-range-bounds.ts";
import {
  type ClipContext,
  type NoteContext,
  type NoteProperties,
  type TimeRange,
  type TransformResult,
} from "./helpers/transform-context.ts";
import {
  evaluateExpression,
  evaluateTransformAST,
  isNoteOp,
} from "./helpers/transform-evaluation.ts";
import {
  type PitchRange,
  type NoteOp,
  type TransformAssignment,
  type TransformStatement,
  parse as parseTransform,
} from "./parser/transform-parser.ts";
import {
  AUDIO_PARAMETERS,
  wrongClipTypeStatements,
} from "./transform-clip-type.ts";
import { checkTransformArgs } from "./transform-arg-checks.ts";
import { applyNoteOp } from "./transform-note-ops.ts";
import { type TransformOutcome } from "./transformed-count.ts";
import { buildOutcome } from "./helpers/note-ops/transform-outcome.ts";

/**
 * Apply transforms to a list of notes in-place
 * @param notes - Notes to transform
 * @param transformString - Transform expression string
 * @param timeSigNumerator - Time signature numerator
 * @param timeSigDenominator - Time signature denominator
 * @param clipContext - Optional clip-level context for clip/bar variables
 * @returns The notes the transforms changed or deleted (see
 *   countTransforms), or undefined if no transforms applied
 */
export function applyTransforms(
  notes: NoteEvent[],
  transformString: string | undefined,
  timeSigNumerator: number,
  timeSigDenominator: number,
  clipContext?: ClipContext,
): TransformOutcome | undefined {
  if (!transformString || notes.length === 0) {
    return undefined;
  }

  const ast = tryParseTransform(
    transformString,
    timeSigDenominator,
    timeSigNumerator,
  );

  for (const reason of wrongClipTypeStatements(ast, false).reasons) {
    clipDetail(reason);
  }

  sortInMusicalOrder(notes);

  const clipTimeRange = clipSpan(notes, timeSigDenominator, clipContext);

  // Track which notes a MIDI transform selected, by object: note ops rebuild
  // the array, so indices don't survive them. What counts as changed or
  // deleted is settled at the end, against how each note started.
  const touched = new Set<NoteEvent>();
  const original = new Map(notes.map((note) => [note, { ...note }]));
  const roots = new Map<NoteEvent, ReadonlySet<NoteEvent>>();
  let anySelected = false;
  let failed = false;

  // Process statements sequentially (statement-major order).
  // Each statement is fully applied before the next one runs.
  // This enables stacked transforms, pitch-range-filtered note.index, and
  // note-count ops (ratchet/merge/split/repeat) whose output the next statement sees.
  for (let j = 0; j < ast.length; j++) {
    const stmt = ast[j] as TransformStatement;

    // Note-count op (ratchet/merge/split/repeat): rebuilds the note array in place.
    if (isNoteOp(stmt)) {
      anySelected = true;
      failed =
        applyTrackedNoteOp(
          stmt,
          notes,
          timeSigNumerator,
          timeSigDenominator,
          arrangementOrigin(clipContext),
          touched,
          roots,
        ) || failed;

      continue;
    }

    // Pitch selectors are per-line: a line's pitch range applies only to that
    // line (no selector = all pitches), mirroring the time-range selector. There
    // is no carryover from earlier lines.
    const pitchRange = stmt.pitchRange ?? null;

    // Skip audio parameters for MIDI clips
    if (AUDIO_PARAMETERS.has(stmt.parameter)) {
      continue;
    }

    // An earlier line may have moved notes, so put them back in order.
    sortInMusicalOrder(notes);

    anySelected = true;
    failed =
      applyAssignmentToNotes(
        stmt,
        pitchRange,
        notes,
        timeSigNumerator,
        timeSigDenominator,
        clipTimeRange,
        clipContext,
        touched,
      ) || failed;
  }

  deleteZeroedNotes(notes);

  return buildOutcome(original, roots, touched, notes, {
    selected: anySelected,
    failed,
  });
}

/**
 * Sort by start time then pitch, so note.index, next.* and legato() follow
 * musical order (Live returns notes sorted by pitch).
 * @param notes - Notes to sort in place
 */
function sortInMusicalOrder(notes: NoteEvent[]): void {
  notes.sort((a, b) => a.start_time - b.start_time || a.pitch - b.pitch);
}

/**
 * Run a note-count op and tally its output as touched: the matched notes it
 * kept and any it made. A skipped op tallies nothing, and earlier tallies keep
 * their notes.
 * @param op - The note-count operation
 * @param notes - Notes to operate on (rebuilt in place)
 * @param timeSigNumerator - Time signature numerator
 * @param timeSigDenominator - Time signature denominator
 * @param originBeats - Arrangement position of note time 0, or undefined
 * @param touched - Set to track which notes were transformed
 * @param roots - Records, for each note an op made, the starting notes it came from
 * @returns True when the op was skipped
 */
function applyTrackedNoteOp(
  op: NoteOp,
  notes: NoteEvent[],
  timeSigNumerator: number,
  timeSigDenominator: number,
  originBeats: number | undefined,
  touched: Set<NoteEvent>,
  roots: Map<NoteEvent, ReadonlySet<NoteEvent>>,
): boolean {
  const {
    notes: produced,
    parents,
    skipped,
  } = applyNoteOp(op, notes, timeSigNumerator, timeSigDenominator, originBeats);

  for (const note of produced) {
    touched.add(note);

    // A note an op made came from the notes it replaced, which may themselves
    // have been made by an earlier op.
    const from = parents.get(note);

    if (from != null) {
      roots.set(
        note,
        new Set(from.flatMap((parent) => [...(roots.get(parent) ?? [parent])])),
      );
    }
  }

  return skipped;
}

/**
 * Delete notes where transforms reduced velocity to 0 or below, or duration to
 * 0 or below (consistent with v0 deletion in bar|beat notation), and raise a
 * surviving velocity below 1 to 1.
 * @param notes - Notes to filter in place
 */
function deleteZeroedNotes(notes: NoteEvent[]): void {
  // A velocity at or below 0 deletes with no warning, on purpose: `delete`, `v0`
  // and `velocity = 0` are the documented way to clear notes, so a warning
  // would fire on every intended delete.
  const surviving = notes.filter(
    (note) => note.velocity > 0 && note.duration > 0,
  );

  // Live drops a note under velocity 1, so a positive value below it becomes 1.
  for (const note of surviving) {
    note.velocity = Math.max(1, note.velocity);
  }

  if (surviving.length === notes.length) {
    return;
  }

  // Warn when a duration transform drove a note to zero/negative length: the
  // note is deleted (not clamped), so surface it rather than vanishing silently.
  // Same-slot copies count once, as they do in the written result.
  const droppedForDuration = dedupeNotesKeepingLast(
    notes.filter((note) => note.duration <= 0),
  ).length;

  if (droppedForDuration > 0) {
    clipDetail(
      `${droppedForDuration} note(s) deleted: duration went to 0 or below`,
    );
  }

  notes.length = 0;
  notes.push(...surviving);
}

/**
 * Apply a single transform assignment to all matching notes.
 * note.index, note.count, and the next.* / legato() lookups all describe the
 * SELECTED notes — those matching both the pitch range AND the time-range
 * selector — so a note's index is 0-based over exactly what the selector picked,
 * not the whole pitch-filtered clip. Transforms are applied immediately so
 * subsequent assignments see mutations.
 * @param assignment - Transform assignment to apply
 * @param pitchRange - Effective pitch range filter (null for no filter)
 * @param notes - Notes to transform
 * @param timeSigNumerator - Time signature numerator
 * @param timeSigDenominator - Time signature denominator
 * @param clipTimeRange - Clip time range for expression evaluation
 * @param clipContext - Optional clip-level context for clip variables
 * @param touched - Set to track the notes selected (changed or not)
 * @returns True when the selector's where() or the expression failed on a note
 */
function applyAssignmentToNotes(
  assignment: TransformAssignment,
  pitchRange: PitchRange | null,
  notes: NoteEvent[],
  timeSigNumerator: number,
  timeSigDenominator: number,
  clipTimeRange: TimeRange,
  clipContext: ClipContext | undefined,
  touched: Set<NoteEvent>,
): boolean {
  // The selected notes are those matching BOTH the pitch range AND the
  // time-range selector. Indexing and next.*/legato() are scoped to this set,
  // so a sub-range selector (e.g. one bar of a ratcheted hat run) gets a
  // 0-based, selection-local index instead of one offset by earlier same-pitch
  // notes outside the window.
  const { indices: selectedIndices, failed: selectionFailed } =
    selectAssignmentNotes(
      assignment,
      pitchRange,
      notes,
      timeSigNumerator,
      timeSigDenominator,
      clipTimeRange,
      clipContext,
    );

  const selectedCount = selectedIndices.length;

  // Selected counts as matched even if the expression then fails or changes
  // nothing, so a result can tell "matched none" from "matched, no change".
  for (const idx of selectedIndices) {
    touched.add(notes[idx] as NoteEvent);
  }

  const beatScale = timeSigDenominator / 4;

  // Pre-compute selected start times in musical beats for legato() tolerance scan
  const selectedStarts = selectedIndices.map(
    (idx) => (notes[idx] as NoteEvent).start_time * beatScale,
  );
  // legato() gives the last note clipEnd - noteStart, so clipEnd must be in
  // note time like the starts: not arrangement time, and not the clip's
  // length when its region doesn't start at 0.
  const clipEnd = clipContext
    ? (clipContext.clipEnd ?? clipContext.clipDuration)
    : undefined;

  // Normalization range for ramp/curve is constant across the assignment's
  // selected notes: the selector's bounds, or the clip range when unscoped.
  // Membership (the per-note skip) was already settled in selectAssignmentNotes.
  const evalTimeRange: TimeRange = assignment.timeRange
    ? timeRangeBoundsInMusicalBeats(assignment.timeRange, timeSigNumerator)
    : clipTimeRange;

  // An evaluation failure (e.g. a wrong function argument count) is usually
  // note-invariant — it would repeat identically for every selected note. Warn
  // once per distinct message for this assignment instead of once per note, so a
  // single malformed line doesn't relay N copies of the same WARNING.
  const warnedFailures = new Set<string>();

  // touched is cumulative across the whole transform, so it can't
  // tell whether THIS assignment applied anything. Count what this one wrote.
  let appliedCount = 0;
  let evaluationFailed = false;

  for (let cursor = 0; cursor < selectedIndices.length; cursor++) {
    const i = selectedIndices[cursor] as number;
    const note = notes[i] as NoteEvent;

    const noteContext = buildNoteContext(
      note,
      timeSigNumerator,
      timeSigDenominator,
      clipTimeRange,
    );

    // Next note in the selected sequence for next.* variables
    const nextNoteIdx = selectedIndices[cursor + 1];
    const nextNote =
      nextNoteIdx != null ? (notes[nextNoteIdx] as NoteEvent) : undefined;

    const legatoContext = {
      starts: selectedStarts,
      cursor,
      clipEnd,
    };

    const noteProperties = buildNoteProperties(
      note,
      cursor,
      selectedCount,
      timeSigDenominator,
      clipContext,
      nextNote,
      legatoContext,
    );

    try {
      const value = evaluateExpression(assignment.expression, {
        position: noteContext.position,
        timeSigNumerator,
        timeSigDenominator,
        timeRange: evalTimeRange,
        noteProperties,
        evaluateExpression,
      });

      // Apply transform immediately (enables stacked transforms)
      applyTransformResult(
        note,
        assignment.parameter,
        assignment.operator,
        value,
        timeSigDenominator,
      );

      touched.add(note);
      appliedCount++;
    } catch (error) {
      evaluationFailed = true;

      const message = `${assignment.parameter} transform failed: ${errorMessage(error)}`;

      if (!warnedFailures.has(message)) {
        warnedFailures.add(message);
        clipDetail(message);
      }
    }
  }

  if (appliedCount > 0) {
    warnShortRamp(
      assignment.expression,
      assignment.timeRange != null,
      selectedStarts,
      evalTimeRange,
      timeSigNumerator,
      timeSigDenominator,
    );
  }

  return selectionFailed || evaluationFailed;
}

/**
 * Evaluate a transform expression for a specific note context
 * @param transformString - Transform expression string
 * @param noteContext - Note context for evaluation
 * @param noteProperties - Note properties for variable access
 * @returns Transform results keyed by parameter name
 */
export function evaluateTransform(
  transformString: string,
  noteContext: NoteContext,
  noteProperties?: NoteProperties,
): Record<string, TransformResult> {
  if (!transformString) {
    return {};
  }

  const ast = tryParseTransform(
    transformString,
    noteContext.timeSig.denominator,
    noteContext.timeSig.numerator,
  );

  return evaluateTransformAST(ast, noteContext, noteProperties);
}

/**
 * Parse a transform string, returning the AST. Throws on parse errors and on a
 * bad argument (see checkTransformArgs for which refuse the call and which fail
 * only the clips whose meter makes them bad).
 * @param transformString - Transform expression string
 * @param timeSigDenominator - Time signature denominator; converts `±n`
 *   beat-position offsets in a `timeRange` to musical beats during the parse
 * @param timeSigNumerator - Time signature numerator (musical beats per bar), or
 *   omitted as audio clips do; lets a `-n` range-bound offset borrow across a bar line during the parse
 * @param clipType - The kind of clip the transform will run on
 * @returns Parsed AST
 * @throws Error with formatted message if parsing or the argument checks fail
 */
export function tryParseTransform(
  transformString: string,
  timeSigDenominator: number,
  timeSigNumerator?: number,
  clipType: "midi" | "audio" = "midi",
): ReturnType<typeof parseTransform> {
  const options = { timeSigDenominator, beatsPerBar: timeSigNumerator };
  let ast: TransformStatement[];

  try {
    ast = parseTransform(transformString, options);
  } catch (error) {
    if (error instanceof Error && error.name === "SyntaxError") {
      throw new Error(
        formatTransformSyntaxError(
          error as PeggySyntaxError,
          transformString,
          options,
        ),
        { cause: error },
      );
    }

    throw error;
  }

  checkTransformArgs(ast, timeSigNumerator ?? 4, timeSigDenominator, clipType);

  return ast;
}

/**
 * The range an unscoped ramp()/curve() runs over: the clip's region, or the
 * notes' own span when the caller gave no clip.
 * @param notes - Notes in musical order, at least one
 * @param timeSigDenominator - Time signature denominator
 * @param clipContext - Optional clip-level context
 * @returns The range in musical beats
 */
function clipSpan(
  notes: NoteEvent[],
  timeSigDenominator: number,
  clipContext: ClipContext | undefined,
): TimeRange {
  if (clipContext) {
    const start = clipContext.startMarker ?? 0;
    const end = clipContext.clipEnd ?? clipContext.clipDuration;

    if (end > start) {
      return { start, end };
    }
  }

  const beatScale = timeSigDenominator / 4;
  const first = notes[0] as NoteEvent;
  const last = notes.at(-1) as NoteEvent;

  return {
    start: first.start_time * beatScale,
    end: (last.start_time + last.duration) * beatScale,
  };
}
