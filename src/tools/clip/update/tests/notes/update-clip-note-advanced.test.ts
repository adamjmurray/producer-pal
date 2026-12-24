// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import { notesHeldBy } from "#src/test/mocks/mock-clip-notes.ts";
import { capturedWarnings } from "#src/shared/max/v8-warning-capture.ts";
import {
  mockMergeNoteTracking,
  note,
  setupAudioClipMock,
  setupMidiClipMock,
  setupUpdateClipMocks,
  type UpdateClipMocks,
} from "#src/tools/clip/update/helpers/update-clip-test-helpers.ts";
import { updateClip } from "#src/tools/clip/update/update-clip.ts";

function expectNoteUpdateCalls(
  clip: UpdateClipMocks["clip123"],
  expectedNotes: unknown[],
): void {
  expect(clip.call).toHaveBeenCalledWith(
    "get_notes_extended",
    0,
    128,
    // Window varies with the mock clip's region; clip-notes.test.ts pins it.
    // Here just assert read+remove spanned pitches.
    expect.any(Number),
    expect.any(Number),
  );
  expect(clip.call).toHaveBeenCalledWith(
    "remove_notes_extended",
    0,
    128,
    expect.any(Number),
    expect.any(Number),
  );
  expect(clip.call).toHaveBeenCalledWith("add_new_notes", {
    notes: expectedNotes,
  });
}

describe("updateClip - Advanced note operations", () => {
  let mocks: UpdateClipMocks;

  beforeEach(() => {
    mocks = setupUpdateClipMocks();
  });

  it("should set loop start when start is provided", async () => {
    setupMidiClipMock(mocks.clip123, { looping: 1, loop_end: 8 });

    await updateClip({
      id: "123",
      start: "1|3",
    });

    expect(mocks.clip123.set).toHaveBeenCalledWith("loop_start", 2);
  });

  it.each([
    ["merging", {}],
    ["replacing", { preTransforms: "delete" }],
  ])(
    "says once that a beat in notes is past the bar when %s in several clips",
    async (_name, args) => {
      setupMidiClipMock(mocks.clip123);
      setupMidiClipMock(mocks.clip456, { signature_numerator: 3 });

      await updateClip({ id: "123,456", notes: "C3 1|9 D3 1|10", ...args });

      expect(capturedWarnings()).toStrictEqual([
        "Beat 9 exceeds the bar (beatsPerBar=4); it will land in a later bar — did you mean a higher bar number?",
      ]);
    },
  );

  it("should delete specific notes with v0", async () => {
    setupMidiClipMock(mocks.clip123);

    // Mock existing notes in the clip
    mockMergeNoteTracking(mocks.clip123, [
      note(60, 0), // C3 at 1|1 - should be deleted
      note(62, 1, { velocity: 80 }), // D3 at 1|2 - should remain
      note(64, 0, { velocity: 90 }), // E3 at 1|1 - should remain
    ]);

    const result = await updateClip({
      id: "123",
      notes: "v0 C3 v100 F3 1|1", // Delete C3 at 1|1, add F3 at 1|1
    });

    // Should call get_notes_extended to read existing notes (exact window is
    // pinned in clip-notes.test.ts; here the length-dependent window varies).
    expect(mocks.clip123.call).toHaveBeenCalledWith(
      "get_notes_extended",
      0,
      128,
      expect.any(Number),
      expect.any(Number),
    );

    expect(notesHeldBy(mocks.clip123)).toStrictEqual([
      note(64, 0, { velocity: 90 }), // E3 at 1|1
      note(65, 0), // New F3 note
      note(62, 1, { velocity: 80 }), // D3 at 1|2
    ]);

    expect(result).toStrictEqual({ id: "123", path: "t0/s0", noteCount: 3 }); // 2 existing (D3, E3) + 1 new (F3), C3 deleted
  });

  it("should handle v0 notes when no existing notes match", async () => {
    setupMidiClipMock(mocks.clip123);

    // Mock existing notes that don't match the v0 note
    mockMergeNoteTracking(mocks.clip123, [note(62, 1, { velocity: 80 })]); // D3 at 1|2 - no match

    await updateClip({
      id: "123",
      notes: "v0 C3 1|1", // Try to delete C3 at 1|1 (doesn't exist)
    });

    expect(notesHeldBy(mocks.clip123)).toStrictEqual([
      note(62, 1, { velocity: 80 }), // Original note preserved
    ]);
  });

  it("should call get_notes_extended to format existing notes", async () => {
    setupMidiClipMock(mocks.clip123);

    // Mock existing notes
    mockMergeNoteTracking(mocks.clip123, []);

    await updateClip({
      id: "123",
      notes: "v100 C3 1|1",
    });

    // Should call get_notes_extended to merge with existing notes
    expectNoteUpdateCalls(mocks.clip123, [note(60, 0)]);
  });

  it("should support bar copy with existing notes", async () => {
    setupMidiClipMock(mocks.clip123);

    // Mock existing notes in bar 1
    mockMergeNoteTracking(mocks.clip123, [
      note(60, 0), // C3 at 1|1
      note(64, 1, { velocity: 80 }), // E3 at 1|2
    ]);

    const result = await updateClip({
      id: "123",
      notes: "@2=1", // Copy bar 1 to bar 2
    });

    // Only the copies are added; the notes in bar 1 stay
    expect(mocks.clip123.call).toHaveBeenCalledWith("add_new_notes", {
      notes: [
        // Copied to bar 2 (starts at beat 4)
        note(60, 4),
        note(64, 5, { velocity: 80 }),
      ],
    });

    expect(result).toStrictEqual({ id: "123", path: "t0/s0", noteCount: 4 }); // 2 existing + 2 copied
  });

  it("reports noteCount across read-clip's window (near overhang counted, far overhang not)", async () => {
    setupMidiClipMock(mocks.clip123, {
      length: 8, // 2 bars
      start_marker: 0,
      end_marker: 8,
      loop_start: 0,
      loop_end: 8,
    });

    // Mock to track added notes and return the subset inside the requested
    // window. get_notes_extended args are (pitchStart, pitchSpan, timeStart,
    // timeSpan), so the window is [timeStart, timeStart + timeSpan).
    let allAddedNotes: Array<{ start_time: number }> = [];

    mocks.clip123.call.mockImplementation(
      (method: string, ...args: unknown[]) => {
        if (method === "add_new_notes") {
          const arg = args[0] as { notes?: typeof allAddedNotes } | undefined;

          allAddedNotes = arg?.notes ?? [];
        } else if (method === "get_notes_extended") {
          const startBeat = (args[2] as number | undefined) ?? 0;
          const span = (args[3] as number | undefined) ?? Infinity;
          const notesInRange = allAddedNotes.filter(
            (n) => n.start_time >= startBeat && n.start_time < startBeat + span,
          );

          return JSON.stringify({ notes: notesInRange });
        }

        return {};
      },
    );

    const result = await updateClip({
      id: "123",
      notes: "C3 1|1 D3 2|1 E3 3|1 F3 6|1", // beats 0, 4, 8, 20
      length: "2bar", // Clip length = 2 bars (8 beats)
    });

    // All 4 notes are written (Live stores notes past the clip length).
    expect(allAddedNotes).toHaveLength(4);

    // noteCount mirrors read-clip's window [-8, 16): beats 0, 4, and the overhang
    // at 8 are counted; F3 at beat 20 (> one clip-length past the end) is not.
    // The notes at beats 8 and 20 are past the region, so they won't play.
    expect(result).toStrictEqual({
      id: "123",
      path: "t0/s0",
      noteCount: 3,
      detail: "2 notes are outside the region and won't play",
    });

    // Window: the region [0, 8) plus a clip-length each side, i.e. [-8, 16).
    expect(mocks.clip123.call).toHaveBeenCalledWith(
      "get_notes_extended",
      0,
      128,
      -8,
      24,
    );
  });

  it("should support bar copy with v0 deletions", async () => {
    setupMidiClipMock(mocks.clip123);

    // Mock existing notes in bar 1
    mockMergeNoteTracking(mocks.clip123, [
      note(60, 0), // C3 at 1|1
      note(64, 1, { velocity: 80 }), // E3 at 1|2
    ]);

    const result = await updateClip({
      id: "123",
      notes: "v0 C3 1|1 @2=1", // Delete C3 at 1|1, then copy bar 1 (now only E3) to bar 2
    });

    // Should have E3 in bar 1 and E3 copied to bar 2 (C3 deleted by v0)
    expect(notesHeldBy(mocks.clip123)).toStrictEqual([
      // E3 remains in bar 1 (C3 deleted)
      note(64, 1, { velocity: 80 }),
      // E3 copied to bar 2 (beat 5)
      note(64, 5, { velocity: 80 }),
    ]);

    expect(result).toStrictEqual({ id: "123", path: "t0/s0", noteCount: 2 }); // E3 in bar 1 + E3 in bar 2, C3 deleted
  });

  it("should update warp mode for audio clips", async () => {
    // The mock keeps what Live would: the mode written
    setupAudioClipMock(mocks.clip123, { warp_mode: 4 });

    const result = await updateClip({
      id: "123",
      warpMode: "complex",
    });

    expect(mocks.clip123.set).toHaveBeenCalledWith(
      "warp_mode",
      4, // Complex mode = 4
    );

    expect(result).toStrictEqual({ id: "123", path: "t0/s0" });
  });

  it("should update warping on/off for audio clips", async () => {
    setupAudioClipMock(mocks.clip123);

    const result = await updateClip({
      id: "123",
      warping: true,
    });

    expect(mocks.clip123.set).toHaveBeenCalledWith(
      "warping",
      1, // true = 1
    );

    expect(result).toStrictEqual({ id: "123", path: "t0/s0" });
  });

  it("should update both warp mode and warping together", async () => {
    // Warped to begin with — unwarping an already-unwarped clip is a no-op
    setupAudioClipMock(mocks.clip123, { warping: 1 });

    const result = await updateClip({
      id: "123",
      warpMode: "beats",
      warping: false,
    });

    expect(mocks.clip123.set).toHaveBeenCalledWith(
      "warp_mode",
      0, // Beats mode = 0
    );
    expect(mocks.clip123.set).toHaveBeenCalledWith(
      "warping",
      0, // false = 0
    );

    expect(result).toStrictEqual({ id: "123", path: "t0/s0" });
  });

  // The merge path concatenates existing + new notes, dedupes same-pitch+start
  // collisions (new wins), and cuts overlaps, so Live can't silently drop notes
  // via onset-overlap deletion.
  describe("merge: dedupe + cut overlaps", () => {
    it("cuts the earlier note so a new onset-overlapping same-pitch note can't delete the existing one", async () => {
      setupMidiClipMock(mocks.clip123);

      // Existing C1 at 1|3 (beat 2), a quarter note spanning [2,3].
      mockMergeNoteTracking(mocks.clip123, [note(36, 2, { duration: 1 })]);

      const result = await updateClip({
        id: "123",
        // New C1 half note at 1|2 (beat 1) spanning [1,3] — its onset precedes
        // the existing note's. Added at full length after it, Live would delete
        // the existing note, so the new one is cut before it is added.
        notes: "n/2 C1 1|2",
      });

      expect(
        notesHeldBy(mocks.clip123).map((n) => [n.start_time, n.duration]),
      ).toStrictEqual([
        [1, 1],
        [2, 1],
      ]);
      expect(result).toStrictEqual({
        id: "123",
        path: "t0/s0",
        noteCount: 2,
        detail: "1 note shortened by the next note at the same pitch",
      });
    });

    it("dedupes a same-pitch+start restatement, keeping the new (shorter) note", async () => {
      setupMidiClipMock(mocks.clip123);

      // Existing C1 at 1|1 spanning two beats [0,2].
      mockMergeNoteTracking(mocks.clip123, [note(36, 0, { duration: 2 })]);

      const result = await updateClip({
        id: "123",
        // Restate C1 at 1|1 as a quarter note — overwrites, not doubles up.
        notes: "n/4 C1 1|1",
      });

      expect(
        notesHeldBy(mocks.clip123).map((n) => [n.start_time, n.duration]),
      ).toStrictEqual([[0, 1]]);
      expect(result).toStrictEqual({ id: "123", path: "t0/s0", noteCount: 1 });
    });
  });
});
