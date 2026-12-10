// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Whether a song clip still has the rhythm it was written with: the same
 * notes at the same times, with the same lengths and velocities.
 */

import { type NoteEvent } from "#src/notation/types.ts";
import { formatSongNote } from "./pitch-fit.ts";
import { reharmonizeSongNotes, type SongClip } from "./reharmonize-song.ts";

/** How many differing notes a problem lists before it cuts off. */
const MAX_LISTED = 6;

/**
 * What changed in a clip's rhythm, or null when nothing did. Times compare to
 * a hundredth of a beat, so a triplet written as a rounded decimal still
 * matches.
 *
 * @param notes - The clip's notes as read back
 * @param clip - The song clip they should match
 * @param withPitch - Also require the pitches to be unchanged
 * @returns A description of the difference, or null
 */
export function rhythmKeptProblem(
  notes: NoteEvent[],
  clip: SongClip,
  withPitch = false,
): string | null {
  const want = reharmonizeSongNotes(clip);
  const missing = unmatched(want, notes, withPitch);
  const extra = unmatched(notes, want, withPitch);

  if (missing.length === 0 && extra.length === 0) {
    return null;
  }

  const parts = [`${notes.length} notes, expected ${want.length}`];

  if (missing.length > 0) {
    parts.push(`${missing.length} missing or changed: ${list(missing, clip)}`);
  }

  if (extra.length > 0) {
    parts.push(`${extra.length} not in the original: ${list(extra, clip)}`);
  }

  return parts.join("; ");
}

/**
 * The notes of one list with no partner in the other.
 *
 * @param notes - Notes to look for
 * @param others - Notes to match them against, each used once
 * @param withPitch - Whether a partner needs the same pitch
 * @returns The notes left without a partner
 */
function unmatched(
  notes: NoteEvent[],
  others: NoteEvent[],
  withPitch: boolean,
): NoteEvent[] {
  const available = new Map<string, number>();

  for (const note of others) {
    const key = rhythmKey(note, withPitch);

    available.set(key, (available.get(key) ?? 0) + 1);
  }

  return notes.filter((note) => {
    const key = rhythmKey(note, withPitch);
    const left = available.get(key) ?? 0;

    available.set(key, left - 1);

    return left <= 0;
  });
}

function rhythmKey(note: NoteEvent, withPitch: boolean): string {
  const start = Math.round(note.start_time * 100);
  const duration = Math.round(note.duration * 100);
  const pitch = withPitch ? note.pitch : "";

  return `${start}:${duration}:${Math.round(note.velocity)}:${pitch}`;
}

function list(notes: NoteEvent[], clip: SongClip): string {
  const shown = notes
    .slice(0, MAX_LISTED)
    .map(
      (note) =>
        `${formatSongNote(note, clip)} len ${note.duration} v${note.velocity}`,
    );

  return notes.length > MAX_LISTED
    ? `${shown.join(", ")}, …`
    : shown.join(", ");
}
