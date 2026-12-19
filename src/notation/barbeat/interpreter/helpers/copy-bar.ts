// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { checkNotationLimit } from "#src/notation/helpers/notation-limit.ts";
import { emitWarning } from "#src/shared/max/v8-max-console.ts";
import { type NoteEvent, type BarCopyNote } from "../../../types.ts";

/**
 * Copy a note to a destination bar
 * @param sourceNote - Source note to copy
 * @param destBar - Destination bar number
 * @param destinationBarStart - Start time of destination bar
 * @param events - Output events array
 * @param notesByBar - Notes by bar cache
 */
export function copyNoteToDestination(
  sourceNote: BarCopyNote,
  destBar: number,
  destinationBarStart: number,
  events: NoteEvent[],
  notesByBar: Map<number, BarCopyNote[]>,
): void {
  // Copy the whole note: an existing clip note carries fields bar|beat can't
  // spell (release velocity), and a copy shouldn't lose them.
  const { relativeTime, originalBar: _originalBar, ...fields } = sourceNote;
  const copiedNote: NoteEvent = {
    ...fields,
    start_time: destinationBarStart + relativeTime,
  };

  checkNotationLimit(events.length + 1, "Note count");
  events.push(copiedNote);

  // Track in notesByBar cache
  let destBarNotes = notesByBar.get(destBar);

  if (destBarNotes == null) {
    destBarNotes = [];
    notesByBar.set(destBar, destBarNotes);
  }

  destBarNotes.push({
    ...copiedNote,
    relativeTime: sourceNote.relativeTime,
    originalBar: destBar,
  });
}

/**
 * Copy notes from one source bar to one destination bar
 * @param sourceBar - Source bar number
 * @param destinationBar - Destination bar number
 * @param notesByBar - Notes by bar cache
 * @param events - Output events array
 * @param barDuration - Duration of a bar
 * @returns True if copy succeeded
 */
export function copyBarToBar(
  sourceBar: number,
  destinationBar: number,
  notesByBar: Map<number, BarCopyNote[]>,
  events: NoteEvent[],
  barDuration: number,
): boolean {
  // Reject self-copy to prevent infinite loop
  if (sourceBar === destinationBar) {
    emitWarning(
      `Cannot copy bar ${sourceBar} to itself (would cause infinite loop)`,
    );

    return false;
  }

  const sourceNotes = notesByBar.get(sourceBar);

  if (sourceNotes == null || sourceNotes.length === 0) {
    // Not warned per-bar: a sparse source (some empty bars) is normal, e.g. a
    // held multi-bar chord. The caller warns once via warnIfSourceEntirelyEmpty
    // only when the ENTIRE source turns out empty.
    return false;
  }

  copyNotesToBar(sourceNotes, destinationBar, barDuration, events, notesByBar);

  return true;
}

/**
 * Copy a bar's notes to a destination bar, shifted to its start
 * @param sourceNotes - Notes of the source bar
 * @param destinationBar - Destination bar number
 * @param barDuration - Duration of a bar
 * @param events - Output events array
 * @param notesByBar - Notes by bar cache
 */
export function copyNotesToBar(
  sourceNotes: BarCopyNote[],
  destinationBar: number,
  barDuration: number,
  events: NoteEvent[],
  notesByBar: Map<number, BarCopyNote[]>,
): void {
  const destinationBarStart = (destinationBar - 1) * barDuration;

  for (const sourceNote of sourceNotes) {
    copyNoteToDestination(
      sourceNote,
      destinationBar,
      destinationBarStart,
      events,
      notesByBar,
    );
  }
}
