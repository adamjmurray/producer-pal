// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Moves notes between a Live clip and the code-facing note format.

import {
  codeNoteToNoteEvent,
  noteEventToCodeNote,
} from "#src/notation/midi-json/midi-json-note.ts";
import { dedupeAndSortNotes } from "#src/notation/helpers/note-sort.ts";
import { type NoteEvent } from "#src/notation/types.ts";
import {
  type CopiedNote,
  rawNotesToNoteEvents,
  readClipNotes,
} from "#src/tools/shared/clip/clip-notes.ts";
import {
  readNotesToEdit,
  writeClipNotes,
} from "#src/tools/shared/clip/notes/write-clip-notes.ts";
import { type CodeNote } from "./code-exec-types.ts";

/**
 * Extract notes from a clip.
 *
 * @param clip - LiveAPI clip object
 * @returns Array of notes in code-facing format
 */
export function extractNotesFromClip(clip: LiveAPI): CodeNote[] {
  const timeSigDenominator = clip.getProperty(
    "signature_denominator",
  ) as number;
  // Read the same window as read-clip, so user code sees a pickup before the
  // clip start too.
  // Muted notes are hidden, as in read-clip; applyNotesToClip keeps them.
  const notes = rawNotesToNoteEvents(readClipNotes(clip).visible);

  return notes.map((note) => noteEventToCodeNote(note, timeSigDenominator));
}

/** What a code write put in the clip, for saying what it did to muted notes. */
export interface AppliedNotes {
  /** How many same-pitch+start duplicates were dropped */
  collisions: number;
  /** Every note written, the muted ones kept included */
  written: NoteEvent[];
  /** The clip's muted notes as they were before the write */
  muted: CopiedNote[];
}

/**
 * Apply notes to a clip, replacing all its visible notes. Muted notes are
 * hidden from user code, so they stay in the clip as they were, unless a user
 * note lands on the same pitch and start. User code hands back plain notes, so
 * only one at an existing note's pitch and start counts as that note and keeps
 * its MPE.
 *
 * @param clip - LiveAPI clip object
 * @param notes - Array of notes in code-facing format
 * @param onLanded - Called once the clip has changed, so a later throw can say so
 * @returns What was written, and the muted notes it was written beside
 */
export function applyNotesToClip(
  clip: LiveAPI,
  notes: CodeNote[],
  onLanded?: () => void,
): AppliedNotes {
  const { notes: edited, mutedNotes, origins } = readNotesToEdit(clip);

  // Convert musical beats back to Ableton beats, then dedupe same-pitch+start
  // collisions (keep-last) and sort ascending by start_time before adding. User
  // code returns notes in arbitrary order and may emit two notes at the same
  // pitch+onset; add_new_notes deletes an earlier same-pitch note when a
  // later-written note overlaps its onset, so an unsorted or duplicated write
  // silently drops notes. Every other write path does this (see note-sort.ts).
  const timeSigDenominator = clip.getProperty(
    "signature_denominator",
  ) as number;
  // Muted notes go under, so a user note at the same pitch+start replaces one.
  const { notes: noteEvents, collisions } = dedupeAndSortNotes(
    notes.map((note) => codeNoteToNoteEvent(note, timeSigDenominator)),
    mutedNotes,
  );

  writeClipNotes(clip, origins, { edited, written: noteEvents, onLanded });

  return { collisions, written: noteEvents, muted: mutedNotes };
}

/** @see getClipNoteCount - re-exported for code-exec API compatibility */
export { getClipNoteCount } from "#src/tools/shared/clip/clip-notes.ts";

// The note model, converters, and validators now live in the notation layer
// (shared with the MIDI JSON notation). Re-exported here so code-exec callers
// and tests keep importing them from this module.
export {
  codeNoteToNoteEvent,
  noteEventToCodeNote,
  validateAndSanitizeNote,
  validateCodeNotes,
} from "#src/notation/midi-json/midi-json-note.ts";
