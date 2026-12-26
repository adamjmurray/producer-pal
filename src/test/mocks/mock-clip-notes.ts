// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// A clip's note list behind the Live calls that read and write it, for tests
// that care what the clip ends up holding rather than which calls were made.

import { SAME_TIME_EPSILON } from "#src/shared/config.ts";

/** A note as get_notes_extended returns it. */
export interface MockClipNote {
  note_id: number;
  pitch: number;
  start_time: number;
  duration: number;
  [field: string]: unknown;
}

export interface MockClipNotes {
  /** The note calls, by name, for a mock object's `methods` */
  methods: Record<string, (...args: unknown[]) => unknown>;
  /** What the clip holds, in start order */
  held: () => MockClipNote[];
}

/**
 * A clip's notes. Every write goes in one note at a time, and each note cuts or
 * deletes what it lands on: the worst Live could do, so a write that depends on
 * its order shows up.
 * @param initial - Notes the clip starts with; one without a note_id gets one
 * @returns The note calls, and what the clip holds
 */
export function mockClipNotes(initial: readonly object[] = []): MockClipNotes {
  let nextId = 1000;
  const withId = (note: object): MockClipNote =>
    ({ note_id: nextId++, ...note }) as MockClipNote;
  let notes = initial.map(withId);
  const held = (): MockClipNote[] =>
    notes.toSorted((a, b) => a.start_time - b.start_time || a.pitch - b.pitch);

  const land = (note: MockClipNote): void => {
    const others = notes.filter((n) => n.note_id !== note.note_id);

    notes = [...others.flatMap((other) => cutBy(other, note)), note];
  };

  const hasId = (id: unknown): boolean => notes.some((n) => n.note_id === id);

  return {
    held,
    methods: {
      get_notes_extended: () => JSON.stringify({ notes: held() }),
      add_new_notes: (arg) => {
        for (const { note_id: _id, ...note } of notesOf(arg)) {
          land(withId(note));
        }
      },
      remove_notes_extended: () => {
        notes = [];
      },
      remove_notes_by_id: (...ids) => {
        if (!ids.every(hasId)) {
          throw new Error("remove_notes_by_id: no such note");
        }

        notes = notes.filter((n) => !ids.includes(n.note_id));
      },
      // Live ignores the whole call when one note isn't in the clip
      apply_note_modifications: (arg) => {
        if (notesOf(arg).every((n) => hasId(n.note_id))) {
          for (const note of notesOf(arg)) {
            // An earlier note in this call may have deleted it
            if (hasId(note.note_id)) {
              land(note);
            }
          }
        }
      },
    },
  };
}

/**
 * What a clip mock holds now, without note ids.
 * @param clip - Anything with a `call` that answers get_notes_extended
 * @param clip.call - The Live call
 * @returns The notes, as the mock lists them
 */
export function notesHeldBy<T = Record<string, number>>(clip: {
  call: (...args: never[]) => unknown;
}): T[] {
  const call = clip.call as (...args: unknown[]) => unknown;
  const { notes } = JSON.parse(
    call("get_notes_extended", 0, 128, 0, 0) as string,
  ) as { notes: MockClipNote[] };

  return notes.map(({ note_id: _id, ...note }) => note as T);
}

/**
 * @param arg - A note call's dictionary
 * @returns The notes in it
 */
function notesOf(arg: unknown): MockClipNote[] {
  return (arg as { notes?: MockClipNote[] } | null | undefined)?.notes ?? [];
}

/**
 * What is left of a note once another lands.
 * @param note - The note already there
 * @param landing - The one landing
 * @returns The note, cut or whole, or nothing when its start is covered
 */
function cutBy(note: MockClipNote, landing: MockClipNote): MockClipNote[] {
  const end = landing.start_time + landing.duration;

  if (
    note.pitch !== landing.pitch ||
    note.start_time >= end ||
    note.start_time + note.duration <= landing.start_time + SAME_TIME_EPSILON
  ) {
    return [note];
  }

  return note.start_time < landing.start_time
    ? [{ ...note, duration: landing.start_time - note.start_time }]
    : [];
}
