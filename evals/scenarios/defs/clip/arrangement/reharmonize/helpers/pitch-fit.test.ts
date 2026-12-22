// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { type NoteEvent } from "#src/notation/types.ts";
import { noteNameToMidi } from "#src/shared/pitch.ts";
import {
  formatSongNote,
  pitchFitProblem,
  voicingProblem,
} from "./pitch-fit.ts";
import {
  KEYS_CLIPS,
  ORIGINAL_PROGRESSION,
  PITCHED_CLIPS,
  reharmonizeSongNotes,
  type SongClip,
  TARGET_PROGRESSION,
} from "./reharmonize-song.ts";

const clipNamed = (name: string): SongClip =>
  PITCHED_CLIPS.find((clip) => clip.name === name) as SongClip;

const note = (name: string, start: number, duration: number): NoteEvent => ({
  pitch: noteNameToMidi(name) as number,
  start_time: start,
  duration,
  velocity: 100,
});

/** A bass clip's worth of downbeat roots, so only the note under test fails. */
const roots = (names: string[]): NoteEvent[] =>
  names.map((name, bar) => note(name, bar * 4, 1));

const TARGET_ROOTS = ["A1", "D2", "G1", "C2", "A1", "D2", "G1", "C2"];

describe("pitchFitProblem", () => {
  it.each(PITCHED_CLIPS)(
    "passes $name as written against the original progression",
    (clip) => {
      expect(
        pitchFitProblem(reharmonizeSongNotes(clip), clip, ORIGINAL_PROGRESSION),
      ).toBeNull();
    },
  );

  it.each(PITCHED_CLIPS)(
    "fails $name as written against the target progression",
    (clip) => {
      expect(
        pitchFitProblem(reharmonizeSongNotes(clip), clip, TARGET_PROGRESSION),
      ).toMatch(/notes don't fit/);
    },
  );

  it("judges a chord pushed an eighth early against the next bar", () => {
    const keys = clipNamed("Keys A");
    // Bar 1 beat 4.5, held a half note: mostly over bar 2's Dm7.
    const pushed = (name: string): NoteEvent[] => [note(name, 3.5, 2)];

    expect(pitchFitProblem(pushed("D3"), keys, TARGET_PROGRESSION)).toBeNull();
    expect(pitchFitProblem(pushed("G3"), keys, TARGET_PROGRESSION)).toContain(
      "G3 at 1|4.5 over Dm7",
    );
  });

  it("accepts either chord for a note split evenly across a bar line", () => {
    const lead = clipNamed("Lead A");
    const across = (name: string): NoteEvent[] => [note(name, 3, 2)];

    // G is in Am7 only, D in Dm7 only, B in neither.
    expect(pitchFitProblem(across("G4"), lead, TARGET_PROGRESSION)).toBeNull();
    expect(pitchFitProblem(across("D4"), lead, TARGET_PROGRESSION)).toBeNull();
    expect(pitchFitProblem(across("B3"), lead, TARGET_PROGRESSION)).toContain(
      "over Am7/Dm7",
    );
  });

  it("allows a short off-beat passing tone in the lead, in key only", () => {
    const lead = clipNamed("Lead A");
    const passing = (name: string): NoteEvent[] => [note(name, 1.5, 0.5)];

    expect(pitchFitProblem(passing("D4"), lead, TARGET_PROGRESSION)).toBeNull();
    expect(
      pitchFitProblem(passing("Eb4"), lead, TARGET_PROGRESSION),
    ).not.toBeNull();
  });

  it("counts G#, the leading tone, as in the key for a passing tone", () => {
    const bass = clipNamed("Bass");
    // A lead-in to the bar 5 root, over Cmaj7.
    const leadIn = [...roots(TARGET_ROOTS), note("G#1", 15.5, 0.5)];

    expect(pitchFitProblem(leadIn, bass, TARGET_PROGRESSION)).toBeNull();
  });

  it("fails a non-chord tone on a beat or a quarter note or longer", () => {
    const lead = clipNamed("Lead A");

    // D over Am7: on the beat, then off the beat but a quarter long.
    expect(
      pitchFitProblem([note("D4", 1, 0.5)], lead, TARGET_PROGRESSION),
    ).not.toBeNull();
    expect(
      pitchFitProblem([note("D4", 1.5, 1)], lead, TARGET_PROGRESSION),
    ).not.toBeNull();
  });

  it("allows no passing tones in the keys", () => {
    const keys = clipNamed("Keys A");

    expect(
      pitchFitProblem([note("D3", 1.5, 0.5)], keys, TARGET_PROGRESSION),
    ).not.toBeNull();
  });

  it("requires the bass downbeat to be the root", () => {
    const bass = clipNamed("Bass");

    expect(
      pitchFitProblem(roots(TARGET_ROOTS), bass, TARGET_PROGRESSION),
    ).toBeNull();

    // F is a chord tone of Dm7 but not its root.
    const thirdInBar2 = roots(TARGET_ROOTS.with(1, "F1"));

    expect(pitchFitProblem(thirdInBar2, bass, TARGET_PROGRESSION)).toContain(
      "bar 2 downbeat is F1, not the root of Dm7",
    );
  });

  it("takes a bass note held over the bar line as that bar's downbeat", () => {
    const bass = clipNamed("Bass");
    const held = roots(TARGET_ROOTS).filter((n) => n.start_time !== 24);

    expect(pitchFitProblem(held, bass, TARGET_PROGRESSION)).toContain(
      "no bass note on the bar 7 downbeat",
    );

    held.push(note("G1", 23.5, 2));

    expect(pitchFitProblem(held, bass, TARGET_PROGRESSION)).toBeNull();
  });

  it("by the loose rule, accepts any chord the note sounds over", () => {
    const keys = clipNamed("Keys A");
    // Pushed into bar 2: G is in bar 1's Am7, not in Dm7.
    const pushed = [note("G3", 3.5, 2)];

    expect(pitchFitProblem(pushed, keys, TARGET_PROGRESSION, true)).toBeNull();
    expect(
      pitchFitProblem([note("B2", 3.5, 2)], keys, TARGET_PROGRESSION, true),
    ).toContain("over Am7/Dm7");
  });

  it("by the loose rule, lets the bass play any chord tone on the downbeat", () => {
    const bass = clipNamed("Bass");
    const thirds = roots(TARGET_ROOTS.with(1, "F1"));

    expect(pitchFitProblem(thirds, bass, TARGET_PROGRESSION, true)).toBeNull();
  });

  it.each(PITCHED_CLIPS)(
    "by the loose rule, still fails $name as written",
    (clip) => {
      expect(
        pitchFitProblem(
          reharmonizeSongNotes(clip),
          clip,
          TARGET_PROGRESSION,
          true,
        ),
      ).toMatch(/notes don't fit/);
    },
  );

  it("cuts a long list of misfits short", () => {
    const keys = clipNamed("Keys A");

    expect(
      pitchFitProblem(reharmonizeSongNotes(keys), keys, TARGET_PROGRESSION),
    ).toMatch(/^13 of 40 notes don't fit: .*, …$/);
  });
});

describe("voicingProblem", () => {
  const keys = clipNamed("Keys A");
  // One four-note chord per bar of Am7, Dm7, G7, Cmaj7.
  const VOICINGS = [
    ["A2", "C3", "E3", "G3"],
    ["D3", "F3", "A3", "C4"],
    ["G2", "B2", "D3", "F3"],
    ["C3", "E3", "G3", "B3"],
  ];
  const voiced = (bars: string[][]): NoteEvent[] =>
    bars.flatMap((names, bar) => names.map((n) => note(n, bar * 4, 4)));

  it.each(PITCHED_CLIPS)(
    "passes $name as written against the original progression",
    (clip) => {
      expect(
        voicingProblem(reharmonizeSongNotes(clip), clip, ORIGINAL_PROGRESSION),
      ).toBeNull();
    },
  );

  it.each(KEYS_CLIPS)(
    "fails $name as written against the target progression",
    (clip) => {
      expect(
        voicingProblem(reharmonizeSongNotes(clip), clip, TARGET_PROGRESSION),
      ).toMatch(/isn't/);
    },
  );

  it("by the loose rule, still fails a bar without the root", () => {
    const wrong = voiced(VOICINGS.with(1, ["F3", "A3", "C4", "F4"]));

    expect(voicingProblem(wrong, keys, TARGET_PROGRESSION, true)).toContain(
      "bar 2 isn't Dm7: no D",
    );
  });

  it("by the loose rule, counts the bass toward the chord", () => {
    const fAcf = voiced(VOICINGS.with(1, ["F3", "A3", "C4", "F4"]));
    const bassLine = (
      names: string[],
    ): { notes: NoteEvent[]; clip: SongClip } => ({
      notes: roots(names),
      clip: clipNamed("Bass"),
    });

    expect(
      voicingProblem(
        fAcf,
        keys,
        TARGET_PROGRESSION,
        true,
        bassLine(TARGET_ROOTS),
      ),
    ).toBeNull();
    expect(
      voicingProblem(
        fAcf,
        keys,
        TARGET_PROGRESSION,
        false,
        bassLine(TARGET_ROOTS),
      ),
    ).toBe("bar 2 isn't Dm7: no D");
    expect(
      voicingProblem(
        fAcf,
        keys,
        TARGET_PROGRESSION,
        true,
        bassLine(TARGET_ROOTS.with(1, "F2")),
      ),
    ).toContain("bar 2 isn't Dm7: no D");
  });

  it("by the loose rule, counts a bass note only for the bar it mostly fills", () => {
    const fAcf = voiced(VOICINGS.with(1, ["F3", "A3", "C4", "F4"]));
    // F under bar 2, then a D pushed from bar 2 beat 4.5 into bar 3.
    const bass = [note("F2", 4, 1), note("D2", 7.5, 2)];

    expect(
      voicingProblem(fAcf, keys, TARGET_PROGRESSION, true, {
        notes: bass,
        clip: clipNamed("Bass"),
      }),
    ).toContain("bar 2 isn't Dm7: no D");
  });

  it("passes a bar that sounds the whole chord", () => {
    expect(
      voicingProblem(voiced(VOICINGS), keys, TARGET_PROGRESSION),
    ).toBeNull();
  });

  it("fails F-A-C-F over Dm7: all chord tones, but no root", () => {
    const wrong = voiced(VOICINGS.with(1, ["F3", "A3", "C4", "F4"]));

    expect(voicingProblem(wrong, keys, TARGET_PROGRESSION)).toBe(
      "bar 2 isn't Dm7: no D",
    );
  });

  it("fails E-G-B-E over Cmaj7: all chord tones but no root", () => {
    const wrong = voiced(VOICINGS.with(3, ["E3", "G3", "B3", "E4"]));

    expect(voicingProblem(wrong, keys, TARGET_PROGRESSION)).toContain(
      "bar 4 isn't Cmaj7: no C",
    );
  });

  it("doesn't need the fifth: Dm7 as D-F-C passes", () => {
    const noFifth = voiced(VOICINGS.with(1, ["D3", "F3", "C4"]));

    expect(voicingProblem(noFifth, keys, TARGET_PROGRESSION)).toBeNull();
  });

  it("fails a bar with no seventh", () => {
    const wrong = voiced(VOICINGS.with(2, ["G2", "B2", "D3", "G3"]));

    expect(voicingProblem(wrong, keys, TARGET_PROGRESSION)).toContain(
      "bar 3 isn't G7: no F",
    );
  });

  it("fails a bar with no notes", () => {
    const wrong = voiced(VOICINGS.slice(0, 3));

    expect(voicingProblem(wrong, keys, TARGET_PROGRESSION)).toContain(
      "bar 4 isn't Cmaj7: no C, E, B",
    );
  });

  it("counts a chord pushed an eighth early for the bar it leads into", () => {
    const pushed = voiced(VOICINGS).filter((n) => n.start_time !== 4);

    // Dm7 from bar 1 beat 4.5, held over the bar line.
    pushed.push(...VOICINGS[1]!.map((name) => note(name, 3.5, 4.5)));

    expect(voicingProblem(pushed, keys, TARGET_PROGRESSION)).toBeNull();
  });

  it("does not ask the bass or lead for a whole chord", () => {
    const lead = clipNamed("Lead A");

    expect(
      voicingProblem(
        [note("A3", 0, 1), note("D4", 4, 1)],
        lead,
        TARGET_PROGRESSION,
      ),
    ).toBeNull();
  });
});

describe("formatSongNote", () => {
  it("places a note by song bar, not clip bar", () => {
    expect(formatSongNote(note("E3", 5.5, 1), clipNamed("Keys B"))).toBe(
      "E3 at 6|2.5",
    );
  });
});
