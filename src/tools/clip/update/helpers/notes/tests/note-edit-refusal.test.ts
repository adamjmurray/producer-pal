// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { refuseNoteEditsByMeter } from "../note-edit-parsing.ts";
import { refuseUnreadableNoteEdits } from "../note-edit-refusal.ts";

const MAIN_LANE = "live_set tracks 0 arrangement_clips 0";
const TAKE_LANE = "live_set tracks 0 take_lanes 1 arrangement_clips 0";

/**
 * A stand-in MIDI clip.
 * @param id - The clip's id
 * @param path - Its Live path
 * @param arrangement - Whether it is an arrangement clip
 * @param stepSequencer - Whether it is a step sequencer clip
 * @returns The clip
 */
function clip(
  id: string,
  path: string,
  arrangement: boolean,
  stepSequencer = false,
): LiveAPI {
  const props: Record<string, number> = {
    is_arrangement_clip: arrangement ? 1 : 0,
    is_audio_clip: 0,
    is_midi_clip: 1,
  };

  return {
    id,
    path,
    isStepSequencerClip: stepSequencer,
    getProperty: (name: string) => props[name],
  } as unknown as LiveAPI;
}

/**
 * Check a transform on a range ending at beat 6 on two clips, the first in 6/8
 * and the second in 4/4, which has no sixth beat.
 * @param second - The clip in 4/4
 * @param splitting - Whether the call splits
 * @returns Why each clip that can't read the edit is to be skipped
 */
function check(second: LiveAPI, splitting: boolean): Map<string, string> {
  const first = clip("a", MAIN_LANE, true);

  return refuseUnreadableNoteEdits({
    clips: [first, second],
    noteEdits: { transformString: "1|6-2|1: velocity = 10", context: {} },
    timeSignature: "6/8,4/4",
    targetCount: 2,
    requestedIndexById: new Map([
      ["a", 0],
      [second.id, 1],
    ]),
    splitting,
  });
}

describe("refuseUnreadableNoteEdits", () => {
  it("skips the clip whose own meter can't read the edit, and not the other", () => {
    const skipped = check(clip("b", MAIN_LANE, true), false);

    expect([...skipped.keys()]).toStrictEqual(["b"]);
  });

  it("refuses the whole call when a clip the split will cut can't read it", () => {
    expect(() => check(clip("b", MAIN_LANE, true), true)).toThrow(
      "Invalid time range",
    );
  });

  it("names timeSignature when its list has an empty entry", () => {
    const first = clip("a", MAIN_LANE, true);

    expect(() =>
      refuseUnreadableNoteEdits({
        clips: [first],
        noteEdits: { transformString: "velocity = 10", context: {} },
        timeSignature: "4/4,,3/4",
        targetCount: 3,
        requestedIndexById: new Map([["a", 0]]),
        splitting: false,
      }),
    ).toThrow('invalid timeSignature "4/4,,3/4" - it has an empty entry');
  });

  it.each([
    ["a session clip", clip("b", "live_set tracks 0 clip_slots 0 clip", false)],
    ["a take-lane clip", clip("b", TAKE_LANE, true)],
  ])("only skips %s that a split won't cut", (_label, second) => {
    expect([...check(second, true).keys()]).toStrictEqual(["b"]);
  });
});

describe("refuseNoteEditsByMeter - a step sequencer clip in the same meter", () => {
  it("reads only its transforms, so notes that fail beside it don't fail it", () => {
    const notes = clip("notes", MAIN_LANE, true);
    const steps = clip("steps", TAKE_LANE, true, true);
    const fourFour = { timeSigNumerator: 4, timeSigDenominator: 4 };

    const unreadable = refuseNoteEditsByMeter(
      [notes, steps],
      { notationString: "C3 1|1 ((", context: {} },
      () => fourFour,
      () => false,
    );

    expect([...unreadable.keys()]).toStrictEqual(["notes"]);
  });
});
