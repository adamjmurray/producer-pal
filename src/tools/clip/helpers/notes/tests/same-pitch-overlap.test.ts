// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { type NoteEvent } from "#src/notation/types.ts";
import {
  hasSamePitchOverlap,
  overlapEffects,
} from "#src/tools/clip/helpers/notes/same-pitch-overlap.ts";

/**
 * A written note.
 * @param pitch - MIDI pitch
 * @param start - Start in beats
 * @param duration - Length in beats
 * @returns The note
 */
function note(pitch: number, start: number, duration: number): NoteEvent {
  return { pitch, start_time: start, duration, velocity: 100 } as NoteEvent;
}

/**
 * A note as Live kept it.
 * @param pitch - MIDI pitch
 * @param start - Start in beats
 * @param duration - Length in beats
 * @returns The note, as a read back
 */
function landed(pitch: number, start: number, duration: number) {
  return { pitch, start_time: start, duration };
}

describe("hasSamePitchOverlap", () => {
  it("is true when a note is still sounding as the next one at its pitch starts", () => {
    expect(hasSamePitchOverlap([note(60, 0, 2), note(60, 1, 1)])).toBe(true);
  });

  it("finds the overlap whichever order the notes were written in", () => {
    expect(hasSamePitchOverlap([note(60, 1, 1), note(60, 0, 2)])).toBe(true);
  });

  it("is false for notes that follow each other, written in any order", () => {
    expect(
      hasSamePitchOverlap([
        note(60, 2, 0.5),
        note(60, 0, 0.5),
        note(60, 1, 0.5),
      ]),
    ).toBe(false);
    expect(hasSamePitchOverlap([note(60, 0, 1), note(60, 1, 1)])).toBe(false);
  });

  it("is false for overlapping notes at different pitches", () => {
    expect(hasSamePitchOverlap([note(60, 0, 2), note(62, 1, 1)])).toBe(false);
  });
});

describe("hasSamePitchOverlap tolerance", () => {
  it("lets a note run a thousandth of a beat into the next one", () => {
    expect(hasSamePitchOverlap([note(60, 0, 1.001), note(60, 1, 1)])).toBe(
      false,
    );
    expect(hasSamePitchOverlap([note(60, 0, 1.002), note(60, 1, 1)])).toBe(
      true,
    );
  });
});

describe("overlapEffects", () => {
  const WRITTEN = [note(60, 0, 2), note(60, 1, 1)];

  it("counts a visible note cut by a visible one", () => {
    expect(
      overlapEffects(WRITTEN, new Set(), [landed(60, 0, 1), landed(60, 1, 1)]),
    ).toStrictEqual({ shortened: 1, shortenedByMuted: 0, mutedShortened: 0 });
  });

  it("counts a visible note cut by a muted one apart", () => {
    expect(
      overlapEffects(WRITTEN, new Set([WRITTEN[1] as NoteEvent]), [
        landed(60, 0, 1),
        landed(60, 1, 1),
      ]),
    ).toStrictEqual({ shortened: 0, shortenedByMuted: 1, mutedShortened: 0 });
  });

  it("counts a muted note cut by a visible one apart", () => {
    expect(
      overlapEffects(WRITTEN, new Set([WRITTEN[0] as NoteEvent]), [
        landed(60, 0, 1),
        landed(60, 1, 1),
      ]),
    ).toStrictEqual({ shortened: 0, shortenedByMuted: 0, mutedShortened: 1 });
  });

  it("counts nothing when neither note can be seen", () => {
    expect(
      overlapEffects(WRITTEN, new Set(WRITTEN), [
        landed(60, 0, 1),
        landed(60, 1, 1),
      ]),
    ).toStrictEqual({ shortened: 0, shortenedByMuted: 0, mutedShortened: 0 });
  });

  it("counts nothing for a note that came back as long as it was written", () => {
    expect(
      overlapEffects(WRITTEN, new Set(), [landed(60, 0, 2), landed(60, 1, 1)]),
    ).toStrictEqual({ shortened: 0, shortenedByMuted: 0, mutedShortened: 0 });
  });

  it("matches a written note to the one that came back at its start", () => {
    expect(
      overlapEffects(WRITTEN, new Set(), [landed(60, 1, 1), landed(60, 0, 2)]),
    ).toStrictEqual({ shortened: 0, shortenedByMuted: 0, mutedShortened: 0 });
  });

  it("leaves out a note that didn't come back, or whose pitch has none", () => {
    expect(
      overlapEffects(WRITTEN, new Set(), [landed(60, 1, 1)]),
    ).toStrictEqual({ shortened: 0, shortenedByMuted: 0, mutedShortened: 0 });
    expect(overlapEffects(WRITTEN, new Set(), [])).toStrictEqual({
      shortened: 0,
      shortenedByMuted: 0,
      mutedShortened: 0,
    });
  });

  it("doesn't count the last note at a pitch, which nothing cuts", () => {
    expect(
      overlapEffects([note(60, 0, 2)], new Set(), [landed(60, 0, 1)]),
    ).toStrictEqual({ shortened: 0, shortenedByMuted: 0, mutedShortened: 0 });
  });

  it("orders each pitch's notes by start before pairing them", () => {
    expect(
      overlapEffects(
        [note(60, 2, 1), note(60, 0, 2), note(60, 1, 1)],
        new Set(),
        [landed(60, 0, 1), landed(60, 1, 1), landed(60, 2, 1)],
      ),
    ).toStrictEqual({ shortened: 1, shortenedByMuted: 0, mutedShortened: 0 });
  });

  it("takes a note that came back a thousandth of a beat off its start as another note", () => {
    expect(
      overlapEffects(WRITTEN, new Set(), [
        landed(60, 0.001, 1),
        landed(60, 1, 1),
      ]),
    ).toStrictEqual({ shortened: 0, shortenedByMuted: 0, mutedShortened: 0 });
  });

  it("counts a note that came back a thousandth of a beat short", () => {
    const written = [note(60, 0, 1), note(60, 1, 1)];

    expect(
      overlapEffects(written, new Set(), [
        landed(60, 0, 0.999),
        landed(60, 1, 1),
      ]),
    ).toStrictEqual({ shortened: 1, shortenedByMuted: 0, mutedShortened: 0 });
  });
});
