// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Live drops a note's MPE when its note_id goes, so these check which ids a
// note edit keeps. The mock clip cuts or deletes what each written note lands
// on, so a write in the wrong order loses notes here.

import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  type MockClipNote,
  type MockClipNotes,
  mockClipNotes,
} from "#src/test/mocks/mock-clip-notes.ts";
import {
  type ClipReasons,
  newClipReasons,
} from "#src/tools/clip/update/helpers/entries/clip-reasons.ts";
import { handleNoteUpdates } from "#src/tools/clip/update/helpers/notes/note-updates.ts";

const C3 = 60;
const D3 = 62;
const E3 = 64;

/**
 * A note as Live returns it.
 * @param note_id - Its id
 * @param pitch - MIDI pitch
 * @param start_time - Start in beats
 * @param overrides - Fields to change
 * @returns The note
 */
function live(
  note_id: number,
  pitch: number,
  start_time: number,
  overrides: Partial<MockClipNote> = {},
): MockClipNote {
  return {
    note_id,
    pitch,
    start_time,
    duration: 1,
    velocity: 100,
    mute: 0,
    probability: 1,
    velocity_deviation: 0,
    release_velocity: 30,
    ...overrides,
  };
}

interface Edit {
  notes?: string;
  transforms?: string;
  preTransforms?: string;
}

interface Edited {
  /** The note writes the edit made, in order */
  writes: string[];
  /** Each note the clip holds: its id ("new" for an added one), pitch, start, duration */
  held: [number | "new", number, number, number][];
  store: MockClipNotes;
}

describe("writeClipNotes", () => {
  let reasons: ClipReasons;

  beforeEach(() => {
    reasons = newClipReasons();
  });

  /**
   * Edit a two-bar looping clip the way ppal-update-clip does.
   * @param before - The notes it starts with
   * @param params - The update's note params
   * @param failOn - A Live call that throws
   * @returns What was written and what the clip holds
   */
  function edit(before: MockClipNote[], params: Edit, failOn?: string): Edited {
    const store = mockClipNotes(before);
    const ids = new Set(before.map((note) => note.note_id));
    const writes: string[] = [];
    const clip = {
      id: "123",
      getProperty: (prop: string) =>
        ({ length: 8, loop_end: 8, end_marker: 8, looping: 1 })[prop] ?? 0,
      call: (method: string, ...args: unknown[]) => {
        if (method === failOn) {
          throw new Error("Live failed");
        }

        if (method === "get_notes_extended") {
          const [, , from, span] = args as number[];

          return JSON.stringify({
            notes: store
              .held()
              .filter(
                (note) =>
                  note.start_time >= (from as number) &&
                  note.start_time < (from as number) + (span as number),
              ),
          });
        }

        writes.push(method);

        return store.methods[method]?.(...args);
      },
    } as unknown as LiveAPI;

    handleNoteUpdates(
      clip,
      reasons,
      params.notes,
      params.transforms,
      params.preTransforms,
      4,
      4,
      {
        clipDuration: 8,
        clipIndex: 0,
        clipCount: 1,
        barDuration: 4,
        timeSigDenominator: 4,
      },
      undefined,
    );

    return {
      writes,
      held: store
        .held()
        .map((n) => [
          ids.has(n.note_id) ? n.note_id : "new",
          n.pitch,
          n.start_time,
          n.duration,
        ]),
      store,
    };
  }

  describe("the same notes", () => {
    it("modifies them by id, keeping every field the edit didn't set", () => {
      const before = [live(1, C3, 0), live(2, D3, 1, { probability: 0.5 })];
      const { writes, store } = edit(before, { transforms: "velocity = 90" });

      expect(writes).toStrictEqual(["apply_note_modifications"]);
      expect(store.held()).toStrictEqual(
        before.map((note) => ({ ...note, velocity: 90 })),
      );
    });

    it("writes nothing when nothing changed", () => {
      const { writes } = edit([live(1, C3, 0)], {
        transforms: "velocity = 100",
      });

      expect(writes).toStrictEqual([]);
    });

    it("leaves a muted note alone", () => {
      const muted = live(2, D3, 1, { mute: 1 });
      const { store } = edit([live(1, C3, 0), muted], {
        transforms: "pitch += 12",
      });

      expect(store.held()).toStrictEqual([live(1, C3 + 12, 0), muted]);
    });

    it("moves notes in one call when nothing is in the way", () => {
      const { writes, held } = edit([live(1, C3, 0), live(2, D3, 1)], {
        transforms: "timing += 2",
      });

      expect(writes).toStrictEqual(["apply_note_modifications"]);
      expect(held).toStrictEqual([
        [1, C3, 2, 1],
        [2, D3, 3, 1],
      ]);
    });

    it.each([
      ["onto each other's places", "timing += 1", [1, 2, 3]],
      ["partly over each other", "timing += 0.25", [0.25, 1.25, 2.25]],
    ])("keeps repeated notes that shift %s", (_name, transforms, starts) => {
      const { writes, held } = edit(
        [live(1, C3, 0), live(2, C3, 1), live(3, C3, 2)],
        { transforms },
      );

      // Moved clear of one another first, then into place
      expect(writes).toStrictEqual([
        "apply_note_modifications",
        "apply_note_modifications",
      ]);
      expect(held).toStrictEqual(
        starts.map((start, i) => [i + 1, C3, start, 1]),
      );
    });

    it("keeps two notes that swap pitches", () => {
      const { held } = edit([live(1, C3, 0), live(2, D3, 0)], {
        transforms: "pitch = 122 - note.pitch",
      });

      expect(held).toStrictEqual([
        [2, C3, 0, 1],
        [1, D3, 0, 1],
      ]);
    });

    it("moves them clear of notes past the loop end, which edits don't read", () => {
      const { held } = edit(
        [live(1, C3, 0), live(2, C3, 1), live(3, C3, 7), live(4, C3, 9)],
        { transforms: "timing += 0.5" },
      );

      expect(held).toStrictEqual([
        [1, C3, 0.5, 1],
        [2, C3, 1.5, 1],
        [3, C3, 7.5, 1],
        [4, C3, 9, 1],
      ]);
    });

    it("keeps repeated notes whose order is reversed past where they end now", () => {
      const { held } = edit([live(1, C3, 0), live(2, C3, 1), live(3, C3, 2)], {
        transforms: "timing = 3.5 - note.start",
      });

      expect(held).toStrictEqual([
        [3, C3, 1.5, 1],
        [2, C3, 2.5, 1],
        [1, C3, 3.5, 1],
      ]);
    });

    it("keeps touching notes that all shift by a hair", () => {
      const { held } = edit([live(1, C3, 0), live(2, C3, 1), live(3, C3, 2)], {
        transforms: "timing += 0.0005",
      });

      expect(held.map(([id]) => id)).toStrictEqual([1, 2, 3]);
    });

    it("cuts a lengthened note at the next one, as Live would", () => {
      const { held } = edit([live(1, C3, 0), live(2, C3, 2)], {
        transforms: "duration = 3",
      });

      expect(held).toStrictEqual([
        [1, C3, 0, 2],
        [2, C3, 2, 3],
      ]);
      expect(reasons.said.get("123")).toStrictEqual([
        "1 note shortened by the next note at the same pitch",
      ]);
    });
  });

  describe("a merge", () => {
    it("only adds the new notes", () => {
      const { writes, held, store } = edit([live(1, C3, 0)], {
        notes: "D3 1|2",
      });

      expect(writes).toStrictEqual(["add_new_notes"]);
      expect(held).toStrictEqual([
        [1, C3, 0, 1],
        ["new", D3, 1, 1],
      ]);
      expect(store.held()[0]).toStrictEqual(live(1, C3, 0));
    });

    it("cuts an existing note that a new one overlaps, keeping its id", () => {
      const { writes, held } = edit([live(1, C3, 0, { duration: 4 })], {
        notes: "C3 1|3",
      });

      expect(writes).toStrictEqual([
        "apply_note_modifications",
        "add_new_notes",
      ]);
      expect(held).toStrictEqual([
        [1, C3, 0, 2],
        ["new", C3, 2, 1],
      ]);
    });

    it("cuts a new note at an existing one, instead of deleting it", () => {
      const { held } = edit([live(1, C3, 2)], { notes: "n/1 C3 1|1" });

      expect(held).toStrictEqual([
        ["new", C3, 0, 2],
        [1, C3, 2, 1],
      ]);
    });

    it("never writes an end past the next start, whatever the rounding", () => {
      // 1.2 + (3.4 - 1.2) is a hair over 3.4
      const { held } = edit([live(1, C3, 3.4), live(2, C3, 1.2)], {
        transforms: "duration = 4",
      });

      const [first] = held;

      expect(held.map(([id]) => id)).toStrictEqual([2, 1]);
      expect(1.2 + (first?.[3] as number)).toBeLessThanOrEqual(3.4);
    });

    it("modifies a note restated at its pitch and start", () => {
      const { writes, store } = edit([live(1, C3, 0), live(2, D3, 1)], {
        notes: "v50 n/8 C3 1|1",
      });

      expect(writes).toStrictEqual(["apply_note_modifications"]);
      // What a newly written note would hold: release velocity is Live's default
      expect(store.held()).toStrictEqual([
        live(1, C3, 0, { velocity: 50, duration: 0.5, release_velocity: 64 }),
        live(2, D3, 1),
      ]);
    });

    it.each([1e-9, 5e-7, 9e-7])(
      "keeps a restated note that starts %d early, beside a new note ending there",
      (early) => {
        // As a new note would be, so only the start differs
        const { held } = edit(
          [live(1, C3, 1 - early, { release_velocity: 64 })],
          { notes: "n/4 C3 1|1,2" },
        );

        expect(held).toStrictEqual([
          ["new", C3, 0, 1],
          [1, C3, 1, 1],
        ]);
      },
    );

    it("removes a muted note that a new one lands on", () => {
      const { writes, held } = edit(
        [live(1, C3, 0), live(2, D3, 1, { mute: 1 })],
        { notes: "D3 1|2" },
      );

      expect(writes).toStrictEqual(["remove_notes_by_id", "add_new_notes"]);
      expect(held).toStrictEqual([
        [1, C3, 0, 1],
        ["new", D3, 1, 1],
      ]);
    });
  });

  it("removes, modifies and adds in one edit", () => {
    const { writes, held } = edit(
      [live(1, C3, 0), live(2, D3, 1), live(3, E3, 2)],
      {
        preTransforms: "D3: delete",
        notes: "F3 1|4",
        transforms: "E3: velocity = 5",
      },
    );

    expect(writes).toStrictEqual([
      "remove_notes_by_id",
      "apply_note_modifications",
      "add_new_notes",
    ]);
    expect(held).toStrictEqual([
      [1, C3, 0, 1],
      [3, E3, 2, 1],
      ["new", 65, 3, 1],
    ]);
  });

  it("removes many notes over several calls", () => {
    const many = Array.from({ length: 250 }, (_, i) =>
      live(i + 2, D3, i * 0.03, { duration: 0.02 }),
    );
    const { writes, held } = edit([live(1, C3, 0), ...many], {
      preTransforms: "D3: delete",
    });

    expect(writes).toStrictEqual([
      "remove_notes_by_id",
      "remove_notes_by_id",
      "remove_notes_by_id",
    ]);
    expect(held).toStrictEqual([[1, C3, 0, 1]]);
  });

  it("keeps the note a transform's collapse keeps", () => {
    const { writes, held } = edit([live(1, C3, 0), live(2, C3, 1)], {
      transforms: "timing = 0",
    });

    expect(writes).toStrictEqual([
      "remove_notes_by_id",
      "apply_note_modifications",
    ]);
    expect(held).toStrictEqual([[2, C3, 0, 1]]);
  });

  describe("note-count transforms", () => {
    it("replaces a ratcheted note, and leaves the others", () => {
      const { writes, held } = edit([live(1, C3, 0), live(2, D3, 1)], {
        transforms: "C3: ratchet(2)",
      });

      expect(writes).toStrictEqual(["remove_notes_by_id", "add_new_notes"]);
      expect(held).toStrictEqual([
        ["new", C3, 0, 0.5],
        ["new", C3, 0.5, 0.5],
        [2, D3, 1, 1],
      ]);
    });

    it("keeps the original a repeat copies", () => {
      const { writes, held } = edit([live(1, C3, 0)], {
        transforms: "repeat(n/4)",
      });

      expect(writes).toStrictEqual(["add_new_notes"]);
      expect(held).toStrictEqual([
        [1, C3, 0, 1],
        ["new", C3, 1, 1],
      ]);
    });

    it("replaces notes merged into one", () => {
      const { held } = edit([live(1, C3, 0), live(2, C3, 1)], {
        transforms: "merge()",
      });

      expect(held).toStrictEqual([["new", C3, 0, 2]]);
    });
  });

  describe("an edit that keeps no note", () => {
    it("removes everything and adds the notes", () => {
      const { writes, held } = edit([live(1, C3, 0)], {
        preTransforms: "delete",
        notes: "C3 1|1",
      });

      expect(writes).toStrictEqual(["remove_notes_extended", "add_new_notes"]);
      expect(held).toStrictEqual([["new", C3, 0, 1]]);
    });

    it("only removes when there is nothing to write", () => {
      const { writes, held } = edit([live(1, C3, 0)], {
        preTransforms: "delete",
      });

      expect(writes).toStrictEqual(["remove_notes_extended"]);
      expect(held).toStrictEqual([]);
    });
  });

  describe("a write that fails", () => {
    const before = [live(1, C3, 0), live(2, D3, 1)];
    const mixed = { preTransforms: "D3: delete", notes: "E3 1|3" };

    it("says the notes changed when an earlier step landed", () => {
      reasons.journal = vi.fn();

      expect(() => edit(before, mixed, "add_new_notes")).toThrow("Live failed");
      expect(reasons.journal).toHaveBeenCalledExactlyOnceWith("notes", {
        id: "123",
      });
    });

    it("says nothing when only an empty clip was cleared", () => {
      reasons.journal = vi.fn();

      expect(() => edit([], { notes: "C3 1|1" }, "add_new_notes")).toThrow(
        "Live failed",
      );
      expect(reasons.journal).not.toHaveBeenCalled();
    });

    it("says nothing when the first step fails", () => {
      reasons.journal = vi.fn();

      expect(() => edit(before, mixed, "remove_notes_by_id")).toThrow(
        "Live failed",
      );
      expect(reasons.journal).not.toHaveBeenCalled();
    });
  });
});
