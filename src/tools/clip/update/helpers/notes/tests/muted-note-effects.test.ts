// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import { type NoteEvent } from "#src/notation/types.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import { type ClipNotes } from "#src/tools/shared/clip/clip-notes.ts";
import {
  newClipReasons,
  type ClipReasons,
} from "../../entries/clip-reasons.ts";
import {
  reportMutedCopies,
  reportMutedQuantize,
  reportNoteWriteEffects,
} from "../muted-note-effects.ts";

/**
 * A note as get_notes_extended answers it.
 * @param pitch - MIDI pitch
 * @param start - Start in beats
 * @param muted - Whether the note is muted
 * @param duration - Length in beats
 * @returns The raw note
 */
function raw(pitch: number, start: number, muted = false, duration = 1) {
  return {
    note_id: pitch * 1000 + start,
    pitch,
    start_time: start,
    duration,
    velocity: 100,
    mute: muted ? 1 : 0,
  };
}

/**
 * Register a clip whose notes read back as given.
 * @param notes - The notes the clip holds now
 * @returns The clip
 */
function clipHolding(notes: Array<ReturnType<typeof raw>>): LiveAPI {
  registerMockObject("clip", {
    path: "live_set tracks 0 clip_slots 0 clip",
    type: "Clip",
    properties: {
      is_midi_clip: 1,
      looping: 0,
      length: 8,
      start_marker: 0,
      end_marker: 8,
      loop_start: 0,
      loop_end: 8,
    },
    methods: {
      get_notes_extended: () => JSON.stringify({ notes }),
    },
  });

  return LiveAPI.from("id clip");
}

/**
 * The clip's muted notes as they were before an edit.
 * @param muted - Their raw form
 * @param visibleCount - How many visible notes the clip had
 * @returns What was read before
 */
function before(
  muted: Array<ReturnType<typeof raw>>,
  visibleCount = 1,
): ClipNotes {
  return {
    muted,
    visible: Array.from({ length: visibleCount }, (_, i) => raw(40 + i, 0)),
  } as unknown as ClipNotes;
}

describe("muted note effects", () => {
  let reasons: ClipReasons;

  beforeEach(() => {
    reasons = newClipReasons();
  });

  describe("reportMutedQuantize", () => {
    it("says how many muted notes a quantize moved", () => {
      const clip = clipHolding([raw(60, 0, true), raw(62, 1, true)]);

      reportMutedQuantize(
        clip,
        reasons,
        before([raw(60, 0.2, true), raw(62, 1.1, true), raw(64, 2, true)]),
      );

      expect(reasons.said.get(clip.id)).toStrictEqual([
        "quantized 3 muted notes",
      ]);
    });

    it("doesn't count a muted note that stayed where it was", () => {
      const clip = clipHolding([raw(60, 0, true), raw(62, 1, true)]);

      reportMutedQuantize(
        clip,
        reasons,
        before([raw(60, 0, true), raw(62, 1.1, true)]),
      );

      expect(reasons.said.get(clip.id)).toStrictEqual([
        "quantized 1 muted note",
      ]);
    });

    it("counts two muted notes at one pitch and start one at a time", () => {
      const clip = clipHolding([raw(60, 0, true)]);

      reportMutedQuantize(
        clip,
        reasons,
        before([raw(60, 0, true), raw(60, 0, true)]),
      );

      expect(reasons.said.get(clip.id)).toStrictEqual([
        "quantized 1 muted note",
      ]);
    });

    it("doesn't take a muted note for unmoved more times than there were of it", () => {
      const clip = clipHolding([raw(60, 0, true), raw(60, 0, true)]);

      reportMutedQuantize(
        clip,
        reasons,
        before([raw(60, 0, true), raw(62, 1, true)]),
      );

      expect(reasons.said.get(clip.id)).toStrictEqual([
        "quantized 1 muted note",
      ]);
    });

    it("says a clip of only muted notes moved nothing when none moved", () => {
      const clip = clipHolding([raw(60, 0, true)]);

      reportMutedQuantize(clip, reasons, before([raw(60, 0, true)], 0));

      expect(reasons.said.get(clip.id)).toStrictEqual([
        "quantize moved nothing: the clip has only muted notes, and none moved",
      ]);
    });

    it("says nothing when visible notes were there and no muted note moved", () => {
      const clip = clipHolding([raw(60, 0, true)]);

      reportMutedQuantize(clip, reasons, before([raw(60, 0, true)], 2));

      expect(reasons.said.has(clip.id)).toBe(false);
    });

    it("says nothing for a clip with no muted notes", () => {
      const clip = clipHolding([]);

      reportMutedQuantize(clip, reasons, before([]));

      expect(reasons.said.has(clip.id)).toBe(false);
    });
  });

  describe("reportMutedCopies", () => {
    it("says how many muted notes the doubled window gained", () => {
      const clip = clipHolding([]);

      reportMutedCopies(
        clip,
        reasons,
        1,
        [4, 4],
        [raw(60, 0, true), raw(60, 4, true), raw(62, 5, true)],
      );

      expect(reasons.said.get(clip.id)).toStrictEqual([
        "duplicateLoop copied 1 muted note",
      ]);
    });

    it("counts a note at the window's start, and not one at its end", () => {
      const clip = clipHolding([]);

      reportMutedCopies(
        clip,
        reasons,
        0,
        [4, 4],
        [raw(60, 4, true), raw(62, 8, true)],
      );

      expect(reasons.said.get(clip.id)).toStrictEqual([
        "duplicateLoop copied 1 muted note",
      ]);
    });
  });

  describe("reportNoteWriteEffects", () => {
    const WRITTEN = [
      { pitch: 60, start_time: 0, duration: 2, velocity: 100 },
      { pitch: 60, start_time: 1, duration: 1, velocity: 100 },
    ] as NoteEvent[];

    it("adds up what two passes each found, however many digits it has", () => {
      const clip = clipHolding([]);

      reportNoteWriteEffects(clip, reasons, {
        written: [],
        muted: [],
        replaced: 12,
      });
      reportNoteWriteEffects(clip, reasons, {
        written: [],
        muted: [],
        replaced: 1,
      });

      expect(reasons.said.get(clip.id)).toStrictEqual([
        "replaced 13 muted notes at the same pitch and start",
      ]);
    });

    it("says what Live cut short, read back from the clip", () => {
      const clip = clipHolding([raw(60, 0, false, 1), raw(60, 1, false, 1)]);

      reportNoteWriteEffects(clip, reasons, {
        written: WRITTEN,
        muted: [],
        replaced: 0,
      });

      expect(reasons.said.get(clip.id)).toStrictEqual([
        "1 note shortened by the next note at the same pitch",
      ]);
    });

    it("keeps its notes under another id when told to", () => {
      const clip = clipHolding([]);

      reportNoteWriteEffects(
        clip,
        reasons,
        { written: [], muted: [], replaced: 1 },
        "other",
      );

      expect(reasons.said.get("other")).toHaveLength(1);
      expect(reasons.said.has(clip.id)).toBe(false);
    });

    it("says nothing when no notes were replaced or cut", () => {
      const clip = clipHolding([]);

      reportNoteWriteEffects(clip, reasons, {
        written: [],
        muted: [],
        replaced: 0,
      });

      expect(reasons.said.size).toBe(0);
    });
  });
});
