// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// What the rig's gen~ writes: one piece per stretch of a bar, with the sums the
// test gave it.

import { type World } from "./analyzer-live-api-test-helpers.ts";
import { constant } from "./analyzer-script-test-helpers.ts";

const PIECES_AT = constant("PIECES_AT");
const PIECE_SIZE = constant("PIECE_SIZE");
const PIECES = constant("PIECES");
const RATE = 48_000;

/** The stats buffer before anything is heard. */
export const emptyBuffer = (): number[] =>
  Array.from({ length: PIECES_AT + PIECES * PIECE_SIZE }, () => 0);

const beatsPerBar = (world: World): number =>
  ((world.state.signature_numerator as number) * 4) /
  (world.state.signature_denominator as number);

// gen~ writes a piece: a stretch of the song, or (null) what came before it.
function writePiece(world: World, stretch: [number, number] | null): void {
  const at = PIECES_AT + (world.written % PIECES) * PIECE_SIZE;
  const [start, end] = stretch ?? [0, 0];
  const piece = [...world.sums];

  piece.splice(
    constant("START"),
    6,
    start,
    end,
    1,
    stretch == null ? 0 : 1,
    world.runs,
    counterOf(world),
  );
  world.buffer.splice(at, PIECE_SIZE, ...piece);
  world.written++;
  world.buffer[constant("WRITTEN")] = world.written;
}

/**
 * @param world - The rig's state
 * @returns gen~'s running sample counter
 */
export function counterOf(world: World): number {
  return Math.round((world.now * RATE) / 1000) % constant("COUNTER_WRAP");
}

/**
 * gen~ hears the transport start, where the song time is.
 * @param world - The rig's state
 */
export function hearStart(world: World): void {
  hearStop(world);
  writePiece(world, null);
  world.runs++;
  world.buffer[constant("RUNNING")] = 1;

  const beats = world.state.current_song_time as number;

  world.hearing = { from: beats, to: beats };
}

/**
 * gen~ starts over, counting everything from 0.
 * @param world - The rig's state
 */
export function startOver(world: World): void {
  world.written = 0;
  world.runs = 0;
  world.hearing = null;
  world.buffer[constant("WRITTEN")] = 0;
}

/**
 * gen~ hears the transport stop.
 * @param world - The rig's state
 */
export function hearStop(world: World): void {
  if (!world.stopHeard) {
    world.stopHeard = true;
    world.buffer[constant("RUNNING")] = 0;
  }
}

/**
 * The playhead moves on, or jumps: past the bar's end, or back.
 * @param world - The rig's state
 * @param beats - The song time it moves to
 */
export function moveTo(world: World, beats: number): void {
  const { hearing } = world;

  if (hearing == null) {
    return;
  }

  const bar = beatsPerBar(world);
  const barEnd = (Math.floor(hearing.from / bar + 1e-9) + 1) * bar;

  if (beats >= barEnd) {
    hearing.to = barEnd;
  } else if (beats >= hearing.to - 0.1) {
    hearing.to = Math.max(beats, hearing.to);

    return;
  } else {
    // Live reports the song time in steps, so a loop ends a little past the last.
    hearing.to = Math.ceil(hearing.to);
  }

  endStretch(world);
  world.hearing = { from: beats, to: beats };
}

/**
 * The stretch being heard ends here. One the playhead never moved in still counts
 * as a beat of it: the sums say how much was heard.
 * @param world - The rig's state
 */
export function endStretch(world: World): void {
  if (world.hearing != null) {
    const { from, to } = world.hearing;
    const end = to > from ? to : from + 1;
    // The sums say how much was heard: the last of the stretch.
    const beats =
      ((world.sums[0] as number) / RATE / 60) * (world.state.tempo as number);

    writePiece(world, [Math.max(from, end - beats), end]);
    world.hearing = null;
  }
}
