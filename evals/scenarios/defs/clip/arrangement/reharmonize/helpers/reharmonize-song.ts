// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * The song the reharmonize scenarios start from: 8 bars in A minor on the
 * arrangement of `basic-midi-4-track`, one chord per bar, the progression
 * played twice. The same notes every run.
 *
 * Notes are bar|beat, with bars counted from each clip's own start.
 */

import { interpretNotation } from "#src/notation/barbeat/interpreter/barbeat-interpreter.ts";
import { type NoteEvent } from "#src/notation/types.ts";

/** A chord as pitch classes (C is 0), root first. */
export interface Chord {
  name: string;
  tones: number[];
}

const AM7: Chord = { name: "Am7", tones: [9, 0, 4, 7] };
const FMAJ7: Chord = { name: "Fmaj7", tones: [5, 9, 0, 4] };
const DM7: Chord = { name: "Dm7", tones: [2, 5, 9, 0] };
const E7: Chord = { name: "E7", tones: [4, 8, 11, 2] };
const G7: Chord = { name: "G7", tones: [7, 11, 2, 5] };
const CMAJ7: Chord = { name: "Cmaj7", tones: [0, 4, 7, 11] };

/** Beats in a bar. The song is in 4/4. */
export const BEATS_PER_BAR = 4;

/** What the song is written over. */
export const ORIGINAL_PROGRESSION: Chord[] = [
  AM7,
  FMAJ7,
  DM7,
  E7,
  AM7,
  FMAJ7,
  DM7,
  E7,
];

/** What the scenarios ask for. Bars 1 and 5 keep their chord. */
export const TARGET_PROGRESSION: Chord[] = [
  AM7,
  DM7,
  G7,
  CMAJ7,
  AM7,
  DM7,
  G7,
  CMAJ7,
];

/** One arrangement clip of the song. */
export interface SongClip {
  name: string;
  /** Track index in `basic-midi-4-track`. */
  track: number;
  /** Song bar the clip starts on (1-based). */
  startBar: number;
  /** Clip length in bars. */
  bars: number;
  /** bar|beat notes, one string per bar. */
  notes: string[];
}

/** Kick, snare and hats, with a snare fill into bars 5 and 9. */
const DRUMS: SongClip = {
  name: "Drums",
  track: 0,
  startBar: 1,
  bars: 8,
  notes: [
    "v104 n/16 C1 1|1,2.5,3.5",
    "v98 E1 1|2,4",
    "v84 Gb1 1|1x4@n/4",
    "v58 Gb1 1|1.5x4@n/4",
    "@2-8=1",
    "v72 E1 4|4.5 8|4.5",
    "v90 E1 4|4.75 8|4.75",
  ],
};

/**
 * Roots on the downbeat, a syncopated repeat, then a walk to the next root.
 * G1 in bars 3 and 7 is a passing tone. Bar 6 ends on the bar 7 root, an
 * eighth early and held over the bar line. Where the keys push a chord early,
 * the bass note under it belongs to both chords.
 */
const BASS: SongClip = {
  name: "Bass",
  track: 1,
  startBar: 1,
  bars: 8,
  notes: [
    "v104 n3/8 A1 1|1 v80 n/8 A1 1|2.5 v92 n/4 E2 1|3 v84 n/8 G1 1|4 v76 C2 1|4.5",
    "v104 n3/8 F1 2|1 v80 n/8 F1 2|2.5 v92 n/4 C2 2|3 v84 n/8 A1 2|4 v76 C2 2|4.5",
    "v104 n3/8 D2 3|1 v80 n/8 D2 3|2.5 v92 A1 3|3 v70 G1 3|3.5 v88 F1 3|4 v76 D2 3|4.5",
    "v104 n3/8 E1 4|1 v80 n/8 E1 4|2.5 v92 n/4 B1 4|3 v84 n/8 D2 4|4 v76 G#1 4|4.5",
    "@5=1",
    "v104 n3/8 F1 6|1 v80 n/8 F1 6|2.5 v92 n/4 C2 6|3 v84 n/8 A1 6|4 v100 n/2 D2 6|4.5",
    "v80 n/8 D2 7|2.5 v92 A1 7|3 v70 G1 7|3.5 v88 F1 7|4 v76 D2 7|4.5",
    "v104 n3/8 E1 8|1 v80 n/8 E1 8|2.5 v88 G#1 8|3 v92 B1 8|3.5 v96 D2 8|4 v100 E2 8|4.5",
  ],
};

/**
 * Four-note voicings. In bars 1 and 3 the next bar's chord comes in an eighth
 * early and is held over the bar line.
 */
const KEYS_BARS_1_TO_3 = [
  "v90 n3/8 A2 C3 E3 G3 1|1 v74 n/4 A2 C3 E3 G3 1|2.5 v96 n/2 F2 A2 C3 E3 1|4.5",
  "v78 n/4 F2 A2 C3 E3 2|3 v86 n/8 F2 A2 C3 E3 2|4",
  "v90 n3/8 A2 C3 D3 F3 3|1 v74 n/4 A2 C3 D3 F3 3|2.5 v96 n/2 G#2 B2 D3 E3 3|4.5",
];

const KEYS_A: SongClip = {
  name: "Keys A",
  track: 2,
  startBar: 1,
  bars: 4,
  notes: [
    ...KEYS_BARS_1_TO_3,
    "v78 n/4 G#2 B2 D3 E3 4|3 v86 n/8 G#2 B2 D3 E3 4|4",
  ],
};

/** Keys A again, but the last bar is one long chord. */
const KEYS_B: SongClip = {
  name: "Keys B",
  track: 2,
  startBar: 5,
  bars: 4,
  notes: [...KEYS_BARS_1_TO_3, "v84 n/2 G#2 B2 D3 E3 4|3"],
};

/**
 * Chord tones on the beat and on long notes, with passing tones on short
 * off-beats. The A3 at the end of bar 1 and the C4 at the end of bar 2 are held
 * over the bar line.
 */
const LEAD_A: SongClip = {
  name: "Lead A",
  track: 3,
  startBar: 1,
  bars: 4,
  notes: [
    "v100 n3/8 E4 1|1 v76 n/8 D4 1|2.5 v92 n3/8 C4 1|3 v88 A3 1|4.5",
    "v84 n/8 C4 2|2 v100 n3/8 E4 2|2.5 v90 n/2 C4 2|4.5",
    "v84 n/8 D4 3|2.5 v92 F4 3|3 v104 n/4 A4 3|3.5 v70 n/16 E4 3|4.5 v78 D4 3|4.75",
    "v100 n3/8 E4 4|1 v78 n/8 D4 4|2.5 v86 E4 4|3 v106 n3/8 G#4 4|3.5",
  ],
};

/** The answering phrase, higher, with an eighth-note triplet in its first bar. */
const LEAD_B: SongClip = {
  name: "Lead B",
  track: 3,
  startBar: 5,
  bars: 4,
  notes: [
    "v104 n/4 A4 1|1 v84 n/8 G4 1|2 v96 n3/8 E4 1|2.5",
    "v88 n/12 E4 1|4 v80 G4 1|4+n/12 v74 A4 1|4+n/6",
    "v108 n3/8 C5 2|1 v82 n/8 A4 2|2.5 v94 n/4 F4 2|3 v86 n/8 E4 2|4 v72 G4 2|4.5",
    "v98 n/4 F4 3|1 v80 n/8 D4 3|2 v86 F4 3|2.5 v102 n3/8 A4 3|3 v90 n/8 D5 3|4.5",
    "v104 n3/8 B4 4|1 v84 n/8 G#4 4|2.5 v96 n/2 E4 4|3",
  ],
};

/** The drum clip, which a reharmonization must leave alone. */
export const DRUM_CLIP = DRUMS;

/** The bass clip, which the loose rule counts toward the keys' chords. */
export const BASS_CLIP = BASS;

/** The clips whose pitches follow the chords. */
export const PITCHED_CLIPS: SongClip[] = [BASS, KEYS_A, KEYS_B, LEAD_A, LEAD_B];

/** The chord clips, whose bars must each sound their chord. */
export const KEYS_CLIPS: SongClip[] = [KEYS_A, KEYS_B];

/** Every clip of the song, in the order it is written. */
export const SONG_CLIPS: SongClip[] = [DRUM_CLIP, ...PITCHED_CLIPS];

/**
 * A song clip's notes as written, timed in beats from the clip's start.
 *
 * @param clip - The clip
 * @returns Its notes
 */
export function reharmonizeSongNotes(clip: SongClip): NoteEvent[] {
  return interpretNotation(clip.notes.join(" "), {
    timeSigNumerator: BEATS_PER_BAR,
    timeSigDenominator: 4,
  });
}

/**
 * The arrangement path a song clip lives at.
 *
 * @param clip - The clip
 * @returns Its path, e.g. "t2[5|1]"
 */
export function reharmonizeSongPath(clip: SongClip): string {
  return `t${clip.track}[${clip.startBar}|1]`;
}
