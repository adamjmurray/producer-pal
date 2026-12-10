// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { type NoteEvent } from "#src/notation/types.ts";
import {
  DRUM_CLIP,
  PITCHED_CLIPS,
  reharmonizeSongNotes,
  type SongClip,
} from "./reharmonize-song.ts";
import { rhythmKeptProblem } from "./rhythm-kept.ts";

const LEAD_B = PITCHED_CLIPS.find((clip) => clip.name === "Lead B") as SongClip;

const edited = (
  clip: SongClip,
  edit: (note: NoteEvent, index: number) => NoteEvent,
): NoteEvent[] => reharmonizeSongNotes(clip).map(edit);

describe("rhythmKeptProblem", () => {
  it("passes a clip as written", () => {
    expect(rhythmKeptProblem(reharmonizeSongNotes(LEAD_B), LEAD_B)).toBeNull();
  });

  it("ignores pitch changes unless asked to compare pitch", () => {
    const repitched = edited(DRUM_CLIP, (note) => ({
      ...note,
      pitch: note.pitch + 1,
    }));

    expect(rhythmKeptProblem(repitched, DRUM_CLIP)).toBeNull();
    expect(rhythmKeptProblem(repitched, DRUM_CLIP, true)).toContain(
      "108 missing or changed",
    );
  });

  it("accepts a triplet rounded to two decimals", () => {
    const rounded = edited(LEAD_B, (note) => ({
      ...note,
      start_time: Math.round(note.start_time * 100) / 100,
      duration: Math.round(note.duration * 100) / 100,
    }));

    expect(rhythmKeptProblem(rounded, LEAD_B)).toBeNull();
  });

  it.each([
    ["a moved note", { start_time: 0.25 }],
    ["a stretched note", { duration: 3 }],
    ["a changed velocity", { velocity: 100 }],
  ])("reports %s", (_, change) => {
    const notes = edited(LEAD_B, (note, index) =>
      index === 0 ? { ...note, ...change } : note,
    );

    expect(rhythmKeptProblem(notes, LEAD_B)).toMatch(
      /^19 notes, expected 19; 1 missing or changed: A4 at 5\|1 .*; 1 not in the original: /,
    );
  });

  it("reports a deleted note", () => {
    const notes = reharmonizeSongNotes(LEAD_B).slice(1);

    expect(rhythmKeptProblem(notes, LEAD_B)).toBe(
      "18 notes, expected 19; 1 missing or changed: A4 at 5|1 len 1 v104",
    );
  });

  it("reports a duplicated note, and cuts a long list short", () => {
    const notes = reharmonizeSongNotes(LEAD_B);

    expect(rhythmKeptProblem([...notes, ...notes], LEAD_B)).toMatch(
      /^38 notes, expected 19; 19 not in the original: .*, …$/,
    );
  });
});
