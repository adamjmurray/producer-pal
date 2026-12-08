// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import { type NoteUpdateResult } from "#src/tools/clip/helpers/clip-results.ts";
import { newClipReasons } from "../../entries/clip-reasons.ts";
import { reportNotesOutsideRegion } from "../notes-outside-region.ts";

/**
 * A 1-bar MIDI clip that holds one note inside its region and two outside.
 * @returns The clip
 */
function clipWithNotesOutside(): LiveAPI {
  const note = (pitch: number, start: number) => ({
    note_id: pitch,
    pitch,
    start_time: start,
    duration: 1,
    velocity: 100,
    mute: 0,
  });

  registerMockObject("clip", {
    path: "live_set tracks 0 clip_slots 0 clip",
    type: "Clip",
    properties: {
      is_midi_clip: 1,
      looping: 0,
      length: 4,
      start_marker: 0,
      end_marker: 4,
      loop_start: 0,
      loop_end: 4,
    },
    methods: {
      get_notes_extended: () =>
        JSON.stringify({
          notes: [note(60, 1), note(62, 9), note(64, -3)],
        }),
    },
  });

  return LiveAPI.from("id clip");
}

/**
 * What the call said of the clip, after reporting on one edit.
 * @param edit - What the call sent, over a clip with notes outside its region
 * @param edit.isAudioClip - Whether the clip is audio
 * @param edit.noteResult - What the note write returned
 * @param edit.sent - The call's params
 * @returns The clip's reasons
 */
function reasonsAfter(edit: {
  isAudioClip?: boolean;
  noteResult?: NoteUpdateResult | null;
  sent: Record<string, unknown>;
}): string[] {
  const reasons = newClipReasons();
  const clip = clipWithNotesOutside();

  reportNotesOutsideRegion(
    { clip, reasons, ...edit.sent },
    edit.isAudioClip ?? false,
    edit.noteResult ?? null,
  );

  return reasons.said.get(clip.id) ?? [];
}

describe("reportNotesOutsideRegion", () => {
  it("counts every note outside the region when the call moves it", () => {
    expect(
      reasonsAfter({ sent: { start: "1|1", notationString: "C3 1|1" } }),
    ).toStrictEqual(["2 notes are outside the region and won't play"]);
    expect(
      reasonsAfter({ sent: { length: "1bar", transformString: "pitch += 1" } }),
    ).toStrictEqual(["2 notes are outside the region and won't play"]);
  });

  it("counts only what the write put outside when the region stays", () => {
    expect(
      reasonsAfter({
        noteResult: { noteCount: 3, putOutside: 2 },
        sent: { notationString: "C3 1|1" },
      }),
    ).toStrictEqual(["2 notes landed outside the region and won't play"]);
    expect(
      reasonsAfter({
        noteResult: { noteCount: 3, putOutside: 0 },
        sent: { notationString: "C3 1|1" },
      }),
    ).toStrictEqual([]);
  });

  it("says nothing when no note write came back", () => {
    expect(
      reasonsAfter({ noteResult: null, sent: { notationString: "C3 1|1" } }),
    ).toStrictEqual([]);
  });

  it.each([
    [
      "an audio clip",
      { isAudioClip: true, sent: { start: "1|1", notationString: "C3 1|1" } },
    ],
    [
      "a duplicateLoop",
      { sent: { start: "1|1", notationString: "C3 1|1", duplicateLoop: true } },
    ],
    [
      "an arrangementLength",
      {
        sent: {
          start: "1|1",
          notationString: "C3 1|1",
          arrangementLengthBeats: 8,
        },
      },
    ],
    ["no note edit", { sent: { start: "1|1" } }],
  ])("says nothing for %s", (_label, edit) => {
    expect(reasonsAfter(edit)).toStrictEqual([]);
  });

  it("checks a duplicateLoop sent as false like any other call", () => {
    expect(
      reasonsAfter({
        sent: { start: "1|1", notationString: "C3 1|1", duplicateLoop: false },
      }),
    ).toStrictEqual(["2 notes are outside the region and won't play"]);
  });
});
