// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import { type NoteEvent } from "#src/notation/types.ts";
import * as v8Console from "#src/shared/max/v8-max-console.ts";
import { type CodeNote } from "../code-exec-types.ts";
import {
  applyNotesToClip,
  codeNoteToNoteEvent,
  extractNotesFromClip,
  getClipNoteCount,
  noteEventToCodeNote,
  validateAndSanitizeNote,
  validateCodeNotes,
} from "../clip-notes-exchange.ts";
import { notesHeldBy } from "#src/test/mocks/mock-clip-notes.ts";
import {
  codeNote,
  createClipHolding,
  createMockClip,
  mockGetProperty,
  toLiveApiNote,
} from "./code-exec-test-helpers.ts";

describe("clip-notes-exchange", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("noteEventToCodeNote", () => {
    it("should convert NoteEvent to CodeNote format", () => {
      const noteEvent: NoteEvent = {
        pitch: 60,
        start_time: 2.5,
        duration: 1.0,
        velocity: 100,
        probability: 0.8,
        velocity_deviation: 10,
      };

      const result = noteEventToCodeNote(noteEvent, 4);

      expect(result).toStrictEqual({
        pitch: 60,
        start: 2.5,
        duration: 1.0,
        velocity: 100,
        probability: 0.8,
        velocityDeviation: 10,
      });
    });

    it("should default optional properties", () => {
      const noteEvent: NoteEvent = {
        pitch: 64,
        start_time: 0,
        duration: 0.5,
        velocity: 80,
      };

      const result = noteEventToCodeNote(noteEvent, 4);

      expect(result.probability).toBe(1);
      expect(result.velocityDeviation).toBe(0);
    });

    it("scales Ableton beats to clip musical beats in compound meters", () => {
      // In 6/8 a musical beat is an eighth = 0.5 Ableton (quarter-note) beats, so
      // multiply by denominator/4: an Ableton beat of 3 → musical beat 6.
      const noteEvent: NoteEvent = {
        pitch: 60,
        start_time: 3,
        duration: 1.5,
        velocity: 100,
      };

      const result = noteEventToCodeNote(noteEvent, 8);

      expect(result.start).toBe(6);
      expect(result.duration).toBe(3);
    });
  });

  describe("codeNoteToNoteEvent", () => {
    it("should convert CodeNote to NoteEvent format", () => {
      const input: CodeNote = {
        pitch: 67,
        start: 4.0,
        duration: 2.0,
        velocity: 110,
        probability: 0.5,
        velocityDeviation: 20,
      };

      const result = codeNoteToNoteEvent(input, 4);

      expect(result).toStrictEqual({
        pitch: 67,
        start_time: 4.0,
        duration: 2.0,
        velocity: 110,
        probability: 0.5,
        velocity_deviation: 20,
      });
    });

    it("scales clip musical beats back to Ableton beats in compound meters", () => {
      // Inverse of noteEventToCodeNote: in 6/8, musical beat 6 → Ableton beat 3.
      const input: CodeNote = {
        pitch: 60,
        start: 6,
        duration: 3,
        velocity: 100,
        probability: 1,
        velocityDeviation: 0,
      };

      const result = codeNoteToNoteEvent(input, 8);

      expect(result.start_time).toBe(3);
      expect(result.duration).toBe(1.5);
    });
  });

  describe("extractNotesFromClip", () => {
    it("should extract and convert notes from clip", () => {
      const mockNotes = {
        notes: [
          { pitch: 60, start_time: 0, duration: 1, velocity: 100 },
          { pitch: 64, start_time: 1, duration: 0.5, velocity: 90 },
        ],
      };
      const mockClip = {
        getProperty: mockGetProperty({
          signature_denominator: 4,
          length: 8,
          start_marker: 0,
          end_marker: 8,
          loop_start: 0,
          loop_end: 8,
        }),
        call: vi.fn().mockReturnValue(JSON.stringify(mockNotes)),
      };

      const result = extractNotesFromClip(mockClip as unknown as LiveAPI);

      expect(mockClip.getProperty).toHaveBeenCalledWith("length");
      // length=8 → read-clip's window [-8, 16) so a pickup/overhang is seen.
      expect(mockClip.call).toHaveBeenCalledWith(
        "get_notes_extended",
        0,
        128,
        -8,
        24,
      );
      expect(result).toHaveLength(2);
      expect(result[0]).toStrictEqual({
        pitch: 60,
        start: 0,
        duration: 1,
        velocity: 100,
        probability: 1,
        velocityDeviation: 0,
      });
    });

    it("should return empty array for empty clip", () => {
      const mockClip = createMockClip(4, JSON.stringify({ notes: [] }));

      const result = extractNotesFromClip(mockClip as unknown as LiveAPI);

      expect(result).toStrictEqual([]);
    });
  });

  describe("applyNotesToClip", () => {
    it("should remove existing notes and add new ones", () => {
      const mockClip = createMockClip(4); // signature_denominator
      const notes: CodeNote[] = [codeNote(60, 0)];

      applyNotesToClip(mockClip as unknown as LiveAPI, notes);

      expect(mockClip.call).toHaveBeenCalledWith(
        "remove_notes_extended",
        0,
        128,
        -4,
        12,
      );
      expect(mockClip.call).toHaveBeenCalledWith("add_new_notes", {
        notes: [toLiveApiNote(codeNote(60, 0))],
      });
    });

    it("sorts notes ascending by start_time before adding (same-pitch survival)", () => {
      // User code returned two same-pitch notes later-onset-first. add_new_notes
      // deletes an earlier same-pitch note when a later-written note overlaps its
      // onset, so an unsorted write would drop the beat-0 note. The write must be
      // ascending by start_time so both survive.
      const mockClip = createMockClip(4); // signature_denominator
      const late = codeNote(60, 2, { velocity: 100 });
      const early = codeNote(60, 0, { velocity: 90 });

      applyNotesToClip(mockClip as unknown as LiveAPI, [late, early]);

      // Written ascending by start_time: the beat-0 note first.
      expect(mockClip.call).toHaveBeenCalledWith("add_new_notes", {
        notes: [toLiveApiNote(early), toLiveApiNote(late)],
      });
    });

    it("dedupes same-pitch+start duplicates (keep-last) and returns the count", () => {
      // User code returned two notes at the same pitch and onset. add_new_notes
      // deletes the earlier one when the later overlaps its onset, so without the
      // dedupe one note is silently dropped. Collapse keep-last; the caller says so.
      const warn = vi
        .spyOn(v8Console, "emitWarning")
        .mockImplementation(() => {});
      const mockClip = createMockClip(4); // signature_denominator
      const first = codeNote(60, 0, { duration: 1, velocity: 100 });
      const last = codeNote(60, 0, { duration: 2, velocity: 80 });

      const { collisions: dropped } = applyNotesToClip(
        mockClip as unknown as LiveAPI,
        [first, last],
      );

      // The duplicate collapses to the last write.
      expect(mockClip.call).toHaveBeenCalledWith("add_new_notes", {
        notes: [toLiveApiNote(last)],
      });
      expect(dropped).toBe(1);
      expect(warn).not.toHaveBeenCalled();
    });

    it("converts musical beats back to Ableton beats using the clip meter", () => {
      const mockClip = createMockClip(8); // 6/8 denominator
      const notes: CodeNote[] = [
        codeNote(60, 6, { duration: 3 }), // musical beat 6 → Ableton beat 3,
        // 3 musical eighths → 1.5 Ableton beats
      ];

      applyNotesToClip(mockClip as unknown as LiveAPI, notes);

      expect(mockClip.call).toHaveBeenCalledWith("add_new_notes", {
        notes: [
          {
            pitch: 60,
            start_time: 3,
            duration: 1.5,
            velocity: 100,
            velocity_deviation: 0,
            probability: 1,
          },
        ],
      });
    });

    it("should only remove notes when notes array is empty", () => {
      const mockClip = createMockClip(4); // length=4 → window [-4, 8)

      applyNotesToClip(mockClip as unknown as LiveAPI, []);

      expect(mockClip.call).toHaveBeenCalledTimes(2);
      expect(mockClip.call).toHaveBeenCalledWith(
        "remove_notes_extended",
        0,
        128,
        -4,
        12,
      );
      expect(mockClip.call).not.toHaveBeenCalledWith(
        "add_new_notes",
        expect.anything(),
      );
    });

    it("modifies the notes code hands back at the same pitch and start, and replaces the rest", () => {
      const raw = (note_id: number, note: CodeNote) => ({
        note_id,
        ...toLiveApiNote(note),
        mute: 0,
        release_velocity: 64,
      });
      const mockClip = createClipHolding([
        raw(1, codeNote(60, 0)),
        raw(2, codeNote(62, 1)),
        raw(3, codeNote(64, 2)),
      ]);

      applyNotesToClip(mockClip as unknown as LiveAPI, [
        codeNote(60, 0, { velocity: 20 }), // louder or softer: still note 1
        codeNote(62, 1), // unchanged
        codeNote(65, 2), // another pitch: a new note
      ]);

      expect(
        mockClip.call.mock.calls.filter(([m]) => m !== "get_notes_extended"),
      ).toStrictEqual([
        ["remove_notes_by_id", 3],
        [
          "apply_note_modifications",
          { notes: [raw(1, codeNote(60, 0, { velocity: 20 }))] },
        ],
        ["add_new_notes", { notes: [toLiveApiNote(codeNote(65, 2))] }],
      ]);
    });

    describe("with muted notes in the clip", () => {
      const MUTED = {
        note_id: 9,
        pitch: 64,
        start_time: 1,
        duration: 1,
        velocity: 90,
        probability: 1,
        velocity_deviation: 0,
        mute: 1,
        release_velocity: 50,
      };
      const { note_id: _id, ...MUTED_WRITTEN } = MUTED;

      it("leaves them untouched beside the user's notes", () => {
        const mockClip = createClipHolding([MUTED]);
        const late = codeNote(60, 2, { velocity: 100 });

        applyNotesToClip(mockClip as unknown as LiveAPI, [late]);

        expect(notesHeldBy(mockClip)).toStrictEqual([
          MUTED_WRITTEN,
          toLiveApiNote(late),
        ]);
      });

      it("keeps them when user code returns no notes", () => {
        const visible = { ...MUTED, note_id: 10, pitch: 60, mute: 0 };
        const mockClip = createClipHolding([MUTED, visible]);

        applyNotesToClip(mockClip as unknown as LiveAPI, []);

        expect(notesHeldBy(mockClip)).toStrictEqual([MUTED_WRITTEN]);
      });

      it("replaces one with a user note at the same pitch and start, without a warning", () => {
        const warn = vi
          .spyOn(v8Console, "emitWarning")
          .mockImplementation(() => {});
        const mockClip = createMockClip(4, JSON.stringify({ notes: [MUTED] }));
        const same = codeNote(64, 1, { velocity: 80 });

        applyNotesToClip(mockClip as unknown as LiveAPI, [same]);

        expect(mockClip.call).toHaveBeenCalledWith("add_new_notes", {
          notes: [toLiveApiNote(same)],
        });
        expect(warn).not.toHaveBeenCalled();
      });

      it("hides them from user code", () => {
        const visible = { ...MUTED, pitch: 60, mute: 0 };
        const mockClip = createMockClip(
          4,
          JSON.stringify({ notes: [visible, MUTED] }),
        );

        const notes = extractNotesFromClip(mockClip as unknown as LiveAPI);

        expect(notes.map((note) => note.pitch)).toStrictEqual([60]);
      });
    });
  });

  describe("getClipNoteCount", () => {
    it("should count notes across read-clip's window", () => {
      const mockClip = createMockClip(
        8,
        JSON.stringify({ notes: [{}, {}, {}] }),
      );

      const result = getClipNoteCount(mockClip as unknown as LiveAPI);

      expect(mockClip.getProperty).toHaveBeenCalledWith("length");
      // length=8 → window from -8 spanning 24 beats ([-8, 16]), matching
      // read-clip so pickups/overhang are counted (not the old [0, 8]).
      expect(mockClip.call).toHaveBeenCalledWith(
        "get_notes_extended",
        0,
        128,
        -8,
        24,
      );
      expect(result).toBe(3);
    });
  });
  describe("validateAndSanitizeNote", () => {
    it("should validate a valid note", () => {
      const result = validateAndSanitizeNote({
        pitch: 60,
        start: 0,
        duration: 1,
        velocity: 100,
        velocityDeviation: 0,
        probability: 1,
      });

      expect(result.valid).toBe(true);
    });

    it("should reject non-object values", () => {
      expect(validateAndSanitizeNote(null).valid).toBe(false);
      expect(validateAndSanitizeNote("string").valid).toBe(false);
      expect(validateAndSanitizeNote(42).valid).toBe(false);
    });

    it("should reject notes missing required properties", () => {
      expect(validateAndSanitizeNote({ start: 0 }).valid).toBe(false);
      expect(validateAndSanitizeNote({ pitch: 60 }).valid).toBe(false);
      expect(validateAndSanitizeNote({}).valid).toBe(false);
    });

    it("should default duration to 1 and velocity to 100", () => {
      const result = validateAndSanitizeNote({ pitch: 60, start: 0 });

      expect(result.valid).toBe(true);
      expect(result.valid && result.note.duration).toBe(1);
      expect(result.valid && result.note.velocity).toBe(100);
    });

    it("should reject notes with zero or negative duration", () => {
      expect(
        validateAndSanitizeNote({
          pitch: 60,
          start: 0,
          duration: 0,
          velocity: 100,
        }).valid,
      ).toBe(false);
      expect(
        validateAndSanitizeNote({
          pitch: 60,
          start: 0,
          duration: -1,
          velocity: 100,
        }).valid,
      ).toBe(false);
    });

    it("rejects a pitch outside 0-127 instead of clamping it", () => {
      expect(
        validateAndSanitizeNote(
          { pitch: 200, start: 0, duration: 1, velocity: 100 },
          { longKeys: true },
        ),
      ).toStrictEqual({ valid: false, reason: "pitch 200 is outside 0-127" });
    });

    it("should clamp velocity to 1-127", () => {
      const low = validateAndSanitizeNote({
        pitch: 60,
        start: 0,
        duration: 1,
        velocity: 0,
      });
      const high = validateAndSanitizeNote({
        pitch: 60,
        start: 0,
        duration: 1,
        velocity: 200,
      });

      expect(low.valid && low.note.velocity).toBe(1);
      expect(high.valid && high.note.velocity).toBe(127);
    });

    it("keeps velocity 0 with allowVelocityZero (MIDI JSON's delete marker)", () => {
      // Only MIDI JSON opts in; user code returning velocity 0 still clamps to 1
      // (above), since Live rejects it and there is nothing to delete.
      const result = validateAndSanitizeNote(
        { pitch: 60, start: 0, duration: 1, velocity: 0 },
        { allowVelocityZero: true },
      );

      expect(result.valid && result.note.velocity).toBe(0);
    });

    it("should default optional properties", () => {
      const result = validateAndSanitizeNote({
        pitch: 60,
        start: 0,
        duration: 1,
        velocity: 100,
      });

      expect(result.valid).toBe(true);
      expect(result.valid && result.note.velocityDeviation).toBe(0);
      expect(result.valid && result.note.probability).toBe(1);
    });
  });

  describe("validateCodeNotes", () => {
    it("should validate an array of notes", () => {
      const result = validateCodeNotes([
        { pitch: 60, start: 0, duration: 1, velocity: 100 },
        { pitch: 72, start: 1, duration: 0.5, velocity: 90 },
      ]);

      expect(result.success).toBe(true);
      expect(result.success && result.notes).toHaveLength(2);
    });

    it("should return error for non-array result", () => {
      const result = validateCodeNotes("not an array");

      expect(result.success).toBe(false);
      expect(!result.success && result.error).toContain("must return an array");
    });

    it("filters out invalid notes and says why, in a code note's keys", () => {
      const result = validateCodeNotes([
        { pitch: 60, start: 0, duration: 1, velocity: 100 },
        { pitch: 60 }, // missing required fields
        null,
        { pitch: 130, start: 0 },
        { pitch: 72, start: 1, duration: 0, velocity: 100 },
        { pitch: 72, start: 1, duration: Infinity },
      ]);

      expect(result.success && result.notes).toHaveLength(1);
      expect(result.success && result.dropped).toStrictEqual([
        "missing or non-numeric pitch/start",
        "not an object",
        "pitch 130 is outside 0-127",
        "duration must be greater than 0",
        "non-finite duration, velocity, or probability",
      ]);
    });

    it("lists the values it clamped", () => {
      const result = validateCodeNotes([
        {
          pitch: 60,
          start: 0,
          velocity: 0,
          velocityDeviation: 200,
          probability: 2,
        },
      ]);

      expect(result.success && result.notes).toStrictEqual([
        {
          pitch: 60,
          start: 0,
          duration: 1,
          velocity: 1,
          velocityDeviation: 127,
          probability: 1,
        },
      ]);
      expect(result.success && result.clamped).toStrictEqual([
        "velocity outside 1 to 127",
        "velocityDeviation outside -127 to 127",
        "probability outside 0 to 1",
      ]);
    });
  });
});
