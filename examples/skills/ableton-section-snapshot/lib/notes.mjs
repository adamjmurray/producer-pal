// notes.mjs - comparing the bar|beat notes of two clips.
//
// ppal-read-clip groups notes by pitch on a track with a Drum Rack and by time
// on any other, so the same notes can read as different text.

import { lengthInQuarters, meterOf, positionInQuarters } from "./time.mjs";

const PITCH = /^([A-G])([b#]?)(-?\d+)$/;
const VELOCITY = /^v(\d+)(?:-(\d+))?$/;
const PROBABILITY = /^p(\d*\.?\d+)$/;
const REPEAT = /^(.+)x(\d+)(?:@(.+))?$/;
const SEMITONES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
// Quarter notes. Each grouping rounds a note's start and length its own way, by
// a few thousandths at most.
const TIME_TOLERANCE = 0.01;
// Live sets probability in steps of 0.01.
const PROBABILITY_TOLERANCE = 0.006;

/**
 * @param {{notes?: string, timeSignature: string}} a - A MIDI clip.
 * @param {{notes?: string, timeSignature: string}} b - Another.
 * @returns {boolean} Whether both hold the same notes, however they're grouped.
 */
export function sameNotes(a, b) {
  const sameText = (a.notes ?? "") === (b.notes ?? "");
  if (sameText && a.timeSignature === b.timeSignature) {
    return true;
  }
  const [ours, theirs] = [a, b].map((clip) =>
    parseNotes(clip.notes ?? "", meterOf(clip.timeSignature)),
  );
  if (ours == null || theirs == null) {
    return sameText;
  }
  return (
    ours.length === theirs.length &&
    ours.every((note, i) => sameNote(note, theirs[i]))
  );
}

function sameNote(a, b) {
  return (
    a.pitch === b.pitch &&
    a.velocity === b.velocity &&
    a.velocityTo === b.velocityTo &&
    Math.abs(a.start - b.start) <= TIME_TOLERANCE &&
    Math.abs(a.length - b.length) <= TIME_TOLERANCE &&
    Math.abs(a.probability - b.probability) <= PROBABILITY_TOLERANCE
  );
}

/**
 * Read the notation ppal-read-clip prints: "v100 n/4 C3 E3 1|1,2 v80-90 p0.5
 * C1 2|1x4@n/8". Velocity, length and probability hold until they change, and
 * pitches are placed by the positions after them.
 * @param {string} text - The notes.
 * @param {{num: number, den: number}} meter - The clip's time signature.
 * @returns {object[] | null} Each note's pitch, start and length (in quarter
 *   notes), velocity range and probability, by pitch and then start; or null if
 *   anything in the text isn't understood.
 */
export function parseNotes(text, meter) {
  const notes = [];
  const state = { velocity: 100, velocityTo: 100, length: 1, probability: 1 };
  const chord = [];
  let placed = false;
  for (const token of text.split(/\s+/).filter(Boolean)) {
    const pitch = pitchOf(token);
    if (pitch != null) {
      if (placed) {
        chord.length = 0;
        placed = false;
      }
      chord.push({ pitch, ...state });
      continue;
    }
    const change = stateChange(token, meter);
    if (change != null) {
      Object.assign(state, change);
      continue;
    }
    const starts = startsOf(token, state.length, meter);
    if (starts == null) {
      return null;
    }
    notes.push(
      ...starts.flatMap((start) => chord.map((note) => ({ ...note, start }))),
    );
    placed = true;
  }
  return notes.sort((a, b) => a.pitch - b.pitch || a.start - b.start);
}

function pitchOf(token) {
  const m = PITCH.exec(token);
  if (m == null) {
    return null;
  }
  const [, letter, accidental, octave] = m;
  const shift = { b: -1, "#": 1 }[accidental] ?? 0;
  return Number(octave) * 12 + SEMITONES[letter] + shift;
}

function stateChange(token, meter) {
  const velocity = VELOCITY.exec(token);
  if (velocity != null) {
    const [, from, to = from] = velocity;
    return { velocity: Number(from), velocityTo: Number(to) };
  }
  const probability = PROBABILITY.exec(token);
  if (probability != null) {
    return { probability: Number(probability[1]) };
  }
  const length = lengthInQuarters(token, meter);
  return length == null ? null : { length };
}

/** "1|1", "1|1,2.5,3+n/12", or "1|1x8@n/16", which steps by the length if bare. */
function startsOf(token, length, meter) {
  const repeat = REPEAT.exec(token);
  if (repeat != null) {
    const [, at, times, every] = repeat;
    const start = positionInQuarters(at, meter);
    const step = every == null ? length : lengthInQuarters(every, meter);
    return start == null || step == null
      ? null
      : Array.from({ length: Number(times) }, (_, i) => start + i * step);
  }
  const [bar, beats = ""] = token.split("|");
  const starts = beats
    .split(",")
    .map((beat) => positionInQuarters(`${bar}|${beat}`, meter));
  return starts.includes(null) ? null : starts;
}
