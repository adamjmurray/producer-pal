// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Live keys a note's MPE curves (pitch bend, pressure, slide) to its note_id, so
// a note that is removed and re-added loses them. An edit changes the notes it
// keeps by id instead.

import { isSameSlot, sortNotes } from "#src/notation/helpers/note-sort.ts";
import { type NoteEvent } from "#src/notation/types.ts";
import { SAME_TIME_EPSILON } from "#src/shared/config.ts";
import { MAX_ARRANGEMENT_POSITION_BEATS } from "#src/tools/constants.ts";
import {
  type CopiedNote,
  rawNotesToCopiedNotes,
  readClipNotes,
  readClipNotesInSpan,
  removeAllClipNotes,
} from "../clip-notes.ts";

/** A note as Live holds it. */
interface LiveNote extends CopiedNote {
  note_id: number;
}

/** The note in the clip that each editable copy was made from. */
type NoteOrigins = Map<NoteEvent, LiveNote>;

interface NotesToEdit {
  visible: Record<string, unknown>[];
  notes: CopiedNote[];
  mutedNotes: CopiedNote[];
  origins: NoteOrigins;
}

interface NoteWrite {
  /** The visible notes after the edit, before same-slot ones were dropped */
  edited: readonly NoteEvent[];
  /** Every note the clip should hold, muted ones included, one per slot */
  written: readonly NoteEvent[];
  /** Called once the clip has changed, so a later throw can say so */
  onLanded?: () => void;
}

/** A smaller difference in length is float noise, not an edit. */
const DURATION_NOISE = 1e-6;

/** Ids go to Max as separate arguments, whose limit is undocumented. */
const MAX_IDS_PER_CALL = 100;

/** What Live gives a new note for each field it is added without. */
const NEW_NOTE_DEFAULTS = {
  mute: 0,
  probability: 1,
  velocity_deviation: 0,
  release_velocity: 64,
};

/**
 * Make a clip hold the given notes. Copies the edit kept are modified by id, new
 * notes are added, and only the rest are removed. An edit that keeps none
 * replaces everything.
 * @param clip - LiveAPI clip object
 * @param origins - Every note the edit read, by its copy ({@link readNotesToEdit})
 * @param write - What to write
 * @param write.edited - The visible notes after the edit, before same-slot ones
 *   were dropped
 * @param write.written - Every note the clip should hold, one per slot
 * @param write.onLanded - Called once the clip has changed
 */
export function writeClipNotes(
  clip: LiveAPI,
  origins: NoteOrigins,
  { edited, written, onLanded }: NoteWrite,
): void {
  const kept = findKeptNotes(origins, edited, written);
  const steps =
    kept.size === 0
      ? replaceSteps(clip, written)
      : editSteps(clip, [...origins.values()], kept, written);

  // Clearing a clip that holds nothing changes nothing
  const firstChange = origins.size === 0 ? 1 : 0;

  for (const [index, step] of steps.entries()) {
    step();

    if (index === firstChange) {
      onLanded?.();
    }
  }
}

/**
 * Read a clip's notes to edit them, in the same window as read-clip. The copies
 * are whole, so a note the edit doesn't touch stays exactly as it was.
 * @param clip - LiveAPI clip object
 * @returns The visible notes as read, copies of them and of the muted notes, and
 *   the note in the clip behind each copy
 */
export function readNotesToEdit(clip: LiveAPI): NotesToEdit {
  const { visible, muted } = readClipNotes(clip);
  const notes = rawNotesToCopiedNotes(visible);
  const mutedNotes = rawNotesToCopiedNotes(muted);
  const rawNotes = [...visible, ...muted] as unknown as LiveNote[];
  const origins: NoteOrigins = new Map(
    [...notes, ...mutedNotes].map((copy, i) => [copy, rawNotes[i] as LiveNote]),
  );

  return { visible, notes, mutedNotes, origins };
}

// --- Private helpers ---

/**
 * Match each written note to the note in the clip it still is: its own origin,
 * or for a new note, the visible note it restates at the same pitch and start.
 * @param origins - Every note the edit read, by its copy
 * @param edited - The visible notes before same-slot ones were dropped
 * @param written - Every note the clip should hold
 * @returns The written notes that already have a note in the clip
 */
function findKeptNotes(
  origins: NoteOrigins,
  edited: readonly NoteEvent[],
  written: readonly NoteEvent[],
): NoteOrigins {
  const kept: NoteOrigins = new Map();
  const newByPitch = new Map<number, NoteEvent[]>();

  for (const note of written) {
    const origin = origins.get(note);
    const samePitch = newByPitch.get(note.pitch);

    if (origin != null) {
      kept.set(note, origin);
    } else if (samePitch != null) {
      samePitch.push(note);
    } else {
      newByPitch.set(note.pitch, [note]);
    }
  }

  for (const note of edited) {
    const origin = origins.get(note);

    if (origin == null || kept.has(note)) {
      continue;
    }

    const restated = notesInSlot(newByPitch.get(note.pitch) ?? [], note).find(
      (other) => !kept.has(other),
    );

    if (restated != null) {
      kept.set(restated, origin);
    }
  }

  return kept;
}

/**
 * @param notes - Notes at one pitch, in start order
 * @param slot - A note at that pitch
 * @returns The notes in its slot
 */
function notesInSlot(
  notes: readonly NoteEvent[],
  slot: NoteEvent,
): readonly NoteEvent[] {
  let low = 0;
  let high = notes.length;

  // Find the first note that isn't too early
  while (low < high) {
    const middle = (low + high) >> 1;
    const note = notes[middle] as NoteEvent;

    if (note.start_time < slot.start_time && !isSameSlot(note, slot)) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }

  let end = low;

  while (end < notes.length && isSameSlot(notes[end] as NoteEvent, slot)) {
    end++;
  }

  return notes.slice(low, end);
}

/**
 * Remove everything, then add the notes.
 * @param clip - LiveAPI clip object
 * @param written - The notes to add, in write order
 * @returns The calls to make, in order
 */
function replaceSteps(
  clip: LiveAPI,
  written: readonly NoteEvent[],
): (() => void)[] {
  const steps = [() => removeAllClipNotes(clip)];

  if (written.length > 0) {
    steps.push(() => clip.call("add_new_notes", { notes: written }));
  }

  return steps;
}

/**
 * Remove, modify and add only what differs.
 * @param clip - LiveAPI clip object
 * @param before - The notes the clip holds
 * @param kept - The note in the clip behind each written note that has one
 * @param written - The notes the clip should hold
 * @returns The calls to make, in order
 */
function editSteps(
  clip: LiveAPI,
  before: LiveNote[],
  kept: NoteOrigins,
  written: readonly NoteEvent[],
): (() => void)[] {
  const keptIds = new Set([...kept.values()].map((note) => note.note_id));
  const removedIds = before
    .map((note) => note.note_id)
    .filter((id) => !keptIds.has(id));
  const modified: LiveNote[] = [];
  const added: NoteEvent[] = [];

  for (const { note, duration } of cutOverlaps(written)) {
    const origin = kept.get(note);

    if (origin == null) {
      added.push({ ...note, duration });
      continue;
    }

    const target = modifiedNote(origin, note, duration);

    if (differs(origin, target)) {
      modified.push(target);
    }
  }

  const steps: (() => void)[] = [];

  for (let i = 0; i < removedIds.length; i += MAX_IDS_PER_CALL) {
    const ids = removedIds.slice(i, i + MAX_IDS_PER_CALL);

    steps.push(() => clip.call("remove_notes_by_id", ...ids));
  }

  if (modified.length > 0) {
    const remaining = before.filter((note) => keptIds.has(note.note_id));

    for (const notes of modifyPasses(clip, remaining, modified)) {
      steps.push(() => clip.call("apply_note_modifications", { notes }));
    }
  }

  if (added.length > 0) {
    steps.push(() => clip.call("add_new_notes", { notes: added }));
  }

  return steps;
}

/**
 * Cut each note at the next one at its pitch, as Live does when notes are added
 * in start order. Here they aren't all added in order, and Live deletes a note
 * whose start is covered by one written later.
 * @param notes - The notes the clip should hold, one per slot
 * @returns The notes in start order, each with the length it can keep
 */
function cutOverlaps(
  notes: readonly NoteEvent[],
): { note: NoteEvent; duration: number }[] {
  const nextStart = new Map<number, number>();

  return sortNotes([...notes])
    .toReversed()
    .map((note) => {
      const next = nextStart.get(note.pitch) ?? Infinity;

      nextStart.set(note.pitch, note.start_time);

      let duration = Math.min(note.duration, next - note.start_time);

      // Rounding can still leave the end a hair past the next start
      if (note.start_time + duration > next) {
        duration -= 1e-9;
      }

      return { note, duration };
    })
    .toReversed();
}

/**
 * @param origin - The note in the clip
 * @param note - What it should become
 * @param duration - The length it can keep
 * @returns The note to hand to apply_note_modifications
 */
function modifiedNote(
  origin: LiveNote,
  note: NoteEvent,
  duration: number,
): LiveNote {
  // A restating note may lack the optional fields; it gets a new note's values
  const full = { ...NEW_NOTE_DEFAULTS, ...note };

  return {
    note_id: origin.note_id,
    pitch: full.pitch,
    start_time: full.start_time,
    duration,
    velocity: full.velocity,
    mute: full.mute,
    probability: full.probability,
    velocity_deviation: full.velocity_deviation,
    release_velocity: full.release_velocity,
  };
}

/**
 * @param origin - The note in the clip
 * @param target - What it should become
 * @returns True when the note needs a write
 */
function differs(origin: LiveNote, target: LiveNote): boolean {
  return (
    // Exact: other notes are cut to end where this one is meant to start, and
    // a hair past where it really starts would delete it
    origin.start_time !== target.start_time ||
    Math.abs(origin.duration - target.duration) > DURATION_NOISE ||
    origin.pitch !== target.pitch ||
    origin.velocity !== target.velocity ||
    origin.mute !== target.mute ||
    origin.probability !== target.probability ||
    origin.velocity_deviation !== target.velocity_deviation ||
    origin.release_velocity !== target.release_velocity
  );
}

/**
 * The modifications to apply, in order. Usually one pass. When a note lands
 * where another one still is (shifting a run of repeated notes, or swapping
 * two), it's undocumented whether Live would cut or delete one, so the notes
 * first move past everything in the clip and past everywhere they end up.
 * @param clip - LiveAPI clip object
 * @param remaining - The kept notes, as the clip holds them
 * @param modified - What the changed ones should become
 * @returns One list of notes per apply_note_modifications call
 */
function modifyPasses(
  clip: LiveAPI,
  remaining: LiveNote[],
  modified: LiveNote[],
): LiveNote[][] {
  if (!landsOnAnother(remaining, modified)) {
    return [modified];
  }

  const modifiedIds = new Set(modified.map((note) => note.note_id));
  const from = Math.min(...remaining.map((note) => note.start_time));
  // Notes past a loop's end aren't in `remaining`, so look for them too
  const everything = readClipNotesInSpan(
    clip,
    from,
    MAX_ARRANGEMENT_POSITION_BEATS,
  ) as unknown as LiveNote[];
  const offset =
    [...everything, ...modified].reduce(
      (end, note) => Math.max(end, endOf(note)),
      from,
    ) - from;
  // In start order, so rounding can only trim a note, not delete one
  const parked = remaining
    .filter((note) => modifiedIds.has(note.note_id))
    .toSorted(byPitchThenStart)
    .map((note) => ({ ...note, start_time: note.start_time + offset }));

  return [parked, modified];
}

/**
 * Whether a modified note would overlap where another note is now.
 * @param remaining - The kept notes, as the clip holds them
 * @param modified - What the changed ones should become
 * @returns True when one lands on another
 */
function landsOnAnother(remaining: LiveNote[], modified: LiveNote[]): boolean {
  const current = remaining.toSorted(byPitchThenStart);
  const targets = modified.toSorted(byPitchThenStart);
  let i = 0;
  let j = 0;

  // Neither list overlaps itself, so one walk through both finds any overlap
  while (i < current.length && j < targets.length) {
    const note = current[i] as LiveNote;
    const target = targets[j] as LiveNote;

    if (
      note.pitch === target.pitch &&
      note.note_id !== target.note_id &&
      // Exact: covering a start by a hair deletes the note, trimming an end
      // doesn't
      note.start_time < endOf(target) &&
      target.start_time < endOf(note) - SAME_TIME_EPSILON
    ) {
      return true;
    }

    if (
      note.pitch < target.pitch ||
      (note.pitch === target.pitch && endOf(note) <= endOf(target))
    ) {
      i++;
    } else {
      j++;
    }
  }

  return false;
}

/**
 * @param a - A note
 * @param b - Another note
 * @returns Sort order by pitch, then start
 */
function byPitchThenStart(a: LiveNote, b: LiveNote): number {
  return a.pitch - b.pitch || a.start_time - b.start_time;
}

/**
 * @param note - A note
 * @returns Where it ends, in beats
 */
function endOf(note: LiveNote): number {
  return note.start_time + note.duration;
}
