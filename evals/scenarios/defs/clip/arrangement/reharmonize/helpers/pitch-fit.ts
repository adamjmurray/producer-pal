// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Whether a song clip's pitches fit a chord progression.
 *
 * A note is judged against the chord it spends most of its time over, so a
 * chord played an eighth early belongs to the bar it leads into. On an exact
 * tie either chord counts.
 *
 * - Keys: every note is a chord tone. `voicingProblem` then checks that each
 *   bar sounds its chord: a bar of F-A-C-F over Dm7 has only chord tones but
 *   isn't Dm7.
 * - Bass and lead: a note on a beat, or a quarter note or longer, is a chord
 *   tone. A shorter off-beat note may be any note of the key, G# included (a
 *   passing tone).
 * - Bass: the note sounding on each downbeat is the chord's root.
 *
 * The loose rule is for a request that didn't spell any of that out: a note
 * may match any chord it sounds over, the bass needn't play roots, and the
 * bass counts toward the keys' chord, so F-A-C-F over a D bass is Dm7.
 */

import { type NoteEvent } from "#src/notation/types.ts";
import { midiToNoteName, PITCH_CLASS_NAMES } from "#src/shared/pitch.ts";
import {
  BEATS_PER_BAR,
  type Chord,
  type SongClip,
} from "./reharmonize-song.ts";

/** Track indices in `basic-midi-4-track`. */
const BASS_TRACK = 1;
const KEYS_TRACK = 2;

/** A minor, natural and harmonic (G#, the leading tone), as pitch classes. */
const KEY_TONES = new Set([9, 11, 0, 2, 4, 5, 7, 8]);

/** Slack for comparing times read back from Live. */
const EPSILON = 0.01;

/** How many misfit notes a problem lists before it cuts off. */
const MAX_LISTED = 8;

/**
 * What doesn't fit the progression in a clip, or null when it all fits.
 *
 * @param notes - The clip's notes, timed in beats from the clip's start
 * @param clip - The song clip they belong to
 * @param progression - One chord per song bar
 * @param loose - Judge by the loose rule
 * @returns A description of the misfits, or null
 */
export function pitchFitProblem(
  notes: NoteEvent[],
  clip: SongClip,
  progression: Chord[],
  loose = false,
): string | null {
  const misfits = notes
    .filter((note) => !fits(note, clip, progression, loose))
    .map(
      (note) =>
        `${formatSongNote(note, clip)} over ${chordsUnder(
          note,
          clip,
          progression,
          loose,
        )
          .map((chord) => chord.name)
          .join("/")}`,
    );

  if (clip.track === BASS_TRACK && !loose) {
    misfits.push(...wrongRoots(notes, clip, progression));
  }

  if (misfits.length === 0) {
    return null;
  }

  const shown = misfits.slice(0, MAX_LISTED).join(", ");

  return `${misfits.length} of ${notes.length} notes don't fit: ${shown}${misfits.length > MAX_LISTED ? ", …" : ""}`;
}

/**
 * A note as "pitch at song bar|beat", for failure messages.
 *
 * @param note - The note, timed in beats from the clip's start
 * @param clip - The song clip it belongs to
 * @returns E.g. "E3 at 6|2.5"
 */
export function formatSongNote(note: NoteEvent, clip: SongClip): string {
  const start = songStart(note, clip);
  const bar = Math.floor(start / BEATS_PER_BAR) + 1;
  const beat = Math.round(((start % BEATS_PER_BAR) + 1) * 1000) / 1000;

  return `${midiToNoteName(note.pitch) ?? note.pitch} at ${bar}|${beat}`;
}

function songStart(note: NoteEvent, clip: SongClip): number {
  return (clip.startBar - 1) * BEATS_PER_BAR + note.start_time;
}

function fits(
  note: NoteEvent,
  clip: SongClip,
  progression: Chord[],
  loose: boolean,
): boolean {
  const pitchClass = note.pitch % 12;
  const chordTone = chordsUnder(note, clip, progression, loose).some((chord) =>
    chord.tones.includes(pitchClass),
  );

  if (chordTone) {
    return true;
  }

  const start = songStart(note, clip);
  const onBeat = Math.abs(start - Math.round(start)) < EPSILON;
  const passing =
    clip.track !== KEYS_TRACK && !onBeat && note.duration < 1 - EPSILON;

  return passing && KEY_TONES.has(pitchClass);
}

/**
 * The chord a note spends most of its time over: two chords on an exact tie.
 *
 * @param note - The note
 * @param clip - The song clip it belongs to
 * @param progression - One chord per song bar
 * @param loose - Count every chord the note sounds over
 * @returns The chord or chords the note is judged against
 */
function chordsUnder(
  note: NoteEvent,
  clip: SongClip,
  progression: Chord[],
  loose: boolean,
): Chord[] {
  return barsUnder(note, clip, progression, loose).map(
    (bar) => progression[bar] as Chord,
  );
}

/**
 * Like `chordsUnder`, but the song bars (0-based), since a chord object
 * repeats in the progression.
 *
 * @param note - The note
 * @param clip - The song clip it belongs to
 * @param progression - One chord per song bar
 * @param loose - Count every chord the note sounds over
 * @returns The bar or bars the note is judged against
 */
function barsUnder(
  note: NoteEvent,
  clip: SongClip,
  progression: Chord[],
  loose: boolean,
): number[] {
  const start = songStart(note, clip);
  const end = start + note.duration;
  const shares = progression.map((_, bar) => {
    const barStart = bar * BEATS_PER_BAR;

    return Math.max(
      0,
      Math.min(end, barStart + BEATS_PER_BAR) - Math.max(start, barStart),
    );
  });
  const least = loose ? EPSILON : Math.max(...shares) - EPSILON;

  return shares.flatMap((share, bar) => (share > least ? [bar] : []));
}

/**
 * Bars whose downbeat bass note isn't the chord's root.
 *
 * @param notes - The bass clip's notes
 * @param clip - The bass clip
 * @param progression - One chord per song bar
 * @returns One message per bar with the wrong note, or with none sounding
 */
function wrongRoots(
  notes: NoteEvent[],
  clip: SongClip,
  progression: Chord[],
): string[] {
  const problems: string[] = [];

  for (let i = 0; i < clip.bars; i++) {
    const bar = clip.startBar + i;
    const chord = progression[bar - 1];
    const downbeat = (bar - 1) * BEATS_PER_BAR;
    const sounding = notes.find((note) => {
      const start = songStart(note, clip);

      return (
        start < downbeat + EPSILON && start + note.duration > downbeat + EPSILON
      );
    });

    if (chord == null) {
      continue;
    }

    if (sounding == null) {
      problems.push(`no bass note on the bar ${bar} downbeat`);
    } else if (sounding.pitch % 12 !== chord.tones[0]) {
      problems.push(
        `bar ${bar} downbeat is ${midiToNoteName(sounding.pitch) ?? sounding.pitch}, not the root of ${chord.name}`,
      );
    }
  }

  return problems;
}

/**
 * What keys bars don't sound their chord: the root, third or seventh never
 * plays. A note counts toward the chord it is judged against, so a chord pushed
 * early counts for the bar it leads into. Only the keys are held to this: a
 * bass or lead line has no chord to voice.
 *
 * @param notes - The clip's notes, timed in beats from the clip's start
 * @param clip - The song clip they belong to
 * @param progression - One chord per song bar
 * @param loose - Count a note toward every chord it sounds over
 * @param bass - The bass line, which the loose rule counts toward the chord
 * @param bass.notes - Its notes, timed in beats from its clip's start
 * @param bass.clip - Its song clip
 * @returns A description of the bars, or null
 */
export function voicingProblem(
  notes: NoteEvent[],
  clip: SongClip,
  progression: Chord[],
  loose = false,
  bass?: { notes: NoteEvent[]; clip: SongClip },
): string | null {
  if (clip.track !== KEYS_TRACK) {
    return null;
  }

  const problems: string[] = [];

  for (let i = 0; i < clip.bars; i++) {
    const bar = clip.startBar + i;
    const chord = progression[bar - 1];

    if (chord == null) {
      continue;
    }

    const under = (
      line: NoteEvent[],
      lineClip: SongClip,
      anyBar: boolean,
    ): number[] =>
      line
        .filter((note) =>
          barsUnder(note, lineClip, progression, anyBar).includes(bar - 1),
        )
        .map((note) => note.pitch % 12);
    // A bass note counts only for the bar it mostly sounds in, so a note
    // pushed into the next bar can't stand in for this bar's root.
    const sounding = new Set([
      ...under(notes, clip, loose),
      ...(loose && bass != null ? under(bass.notes, bass.clip, false) : []),
    ]);
    // Tones are root, third, fifth, seventh: the fifth is optional.
    const missing = [chord.tones[0], chord.tones[1], chord.tones[3]].filter(
      (tone) => tone != null && !sounding.has(tone),
    );

    if (missing.length > 0) {
      problems.push(
        `bar ${bar} isn't ${chord.name}: no ${missing.map((tone) => PITCH_CLASS_NAMES[tone as number]).join(", ")}`,
      );
    }
  }

  return problems.length > 0 ? problems.join("; ") : null;
}
