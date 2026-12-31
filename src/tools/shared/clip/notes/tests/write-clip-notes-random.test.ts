// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Random edits, written by id and by clearing the clip and re-adding every note
// in start order. Both must leave the same notes.

import { describe, expect, it } from "vitest";
import {
  dedupeAndSortNotes,
  sortNotes,
} from "#src/notation/helpers/note-sort.ts";
import { type NoteEvent } from "#src/notation/types.ts";
import {
  type MockClipNote,
  type MockClipNotes,
  mockClipNotes,
} from "#src/test/mocks/mock-clip-notes.ts";
import { seededRandom } from "#src/test/test-data-builders.ts";
import { readNotesToEdit, writeClipNotes } from "../write-clip-notes.ts";

const EDITS = 1500;
const LENGTH = 64;

/** Shifts that land notes on, beside and a hair off one another */
const SHIFTS = [0, 0, 1, -1, 0.5, 1 / 3, -1 / 3, 0.0005, -0.0005, 1e-7, 1e-9];
const DURATIONS = [0.25, 1 / 3, 0.5, 1, 1.0005, 2.5];

type Random = () => number;

const pick = <T>(random: Random, from: readonly T[]): T =>
  from[Math.floor(random() * from.length)] as T;

/**
 * @param random - Random source
 * @returns A note on one of three pitches
 */
function randomNote(random: Random): NoteEvent {
  return {
    pitch: 60 + Math.floor(random() * 3),
    start_time: 4 + Math.floor(random() * 24) / pick(random, [1, 2, 3]),
    duration: pick(random, DURATIONS),
    velocity: 1 + Math.floor(random() * 127),
    probability: 1,
    velocity_deviation: 0,
  };
}

/**
 * Move, stretch, drop, copy and add notes.
 * @param random - Random source
 * @param notes - The clip's notes, changed in place
 * @returns The notes after the edit
 */
function randomEdit(random: Random, notes: NoteEvent[]): NoteEvent[] {
  const shift = pick(random, SHIFTS);
  const mirror = random() < 0.15 ? 20 + random() * 24 : null;
  const share = pick(random, [0, 0.3, 1]);
  const edited = notes.filter(() => random() > 0.1);

  for (const note of edited) {
    if (random() < share) {
      note.start_time =
        mirror == null ? note.start_time + shift : mirror - note.start_time;
      note.pitch = random() < 0.2 ? 121 - note.pitch : note.pitch;
      note.duration = random() < 0.3 ? pick(random, DURATIONS) : note.duration;
    }
  }

  const added = Array.from({ length: Math.floor(random() * 4) }, () =>
    randomNote(random),
  );
  // Restated notes, a hair off the ones they restate
  const restated = edited
    .filter(() => random() < 0.1)
    .map((note) => ({
      ...randomNote(random),
      pitch: note.pitch,
      start_time: note.start_time + pick(random, [0, 1e-9, -5e-7, 0.0005]),
    }));

  return [...edited, ...added, ...restated];
}

/**
 * @param store - A clip's notes
 * @returns A clip that holds them
 */
function clipOf(store: MockClipNotes): LiveAPI {
  return {
    getProperty: (prop: string) =>
      ({ length: LENGTH, loop_end: LENGTH, end_marker: LENGTH, looping: 1 })[
        prop
      ] ?? 0,
    call: (method: string, ...args: unknown[]) =>
      store.methods[method]?.(...args),
  } as unknown as LiveAPI;
}

/**
 * @param notes - What a clip holds
 * @returns The notes by pitch, then start, leaving out differences no one hears
 */
function comparable(notes: MockClipNote[]): unknown[] {
  return notes
    .toSorted((a, b) => a.pitch - b.pitch || a.start_time - b.start_time)
    .map((note) => ({
      pitch: note.pitch,
      velocity: note.velocity,
      start: expect.closeTo(note.start_time, 6),
      // The mock leaves an overlap under SAME_TIME_EPSILON uncut
      duration: expect.closeTo(note.duration, 2),
    }));
}

describe("writeClipNotes, on random edits", () => {
  it("leaves the notes a full rewrite would, and keeps ids", () => {
    for (let seed = 1; seed <= EDITS; seed++) {
      const random = seededRandom(seed);
      const byId = mockClipNotes();

      byId.methods.add_new_notes?.({
        notes: sortNotes(
          Array.from({ length: Math.floor(random() * 14) }, () =>
            randomNote(random),
          ),
        ),
      });

      const before = new Set(byId.held().map((note) => note.note_id));
      const clip = clipOf(byId);
      const { notes, origins } = readNotesToEdit(clip);
      const edited = randomEdit(random, notes);
      const { notes: written } = dedupeAndSortNotes(edited, []);
      const surviving = written
        .map((note) => origins.get(note)?.note_id)
        .filter((id) => id != null);
      const rewritten = mockClipNotes();

      rewritten.methods.add_new_notes?.({ notes: written });
      writeClipNotes(clip, origins, { edited, written });

      const after = byId.held();
      const plain = after
        .toSorted((a, b) => a.pitch - b.pitch || a.start_time - b.start_time)
        .map(({ pitch, velocity, start_time, duration }) => ({
          pitch,
          velocity,
          start: start_time,
          duration,
        }));

      expect(plain, `seed ${seed}`).toStrictEqual(comparable(rewritten.held()));
      expect(
        after.map((note) => note.note_id).filter((id) => before.has(id)),
        `ids, seed ${seed}`,
      ).toStrictEqual(expect.arrayContaining(surviving));
    }
  });
});
