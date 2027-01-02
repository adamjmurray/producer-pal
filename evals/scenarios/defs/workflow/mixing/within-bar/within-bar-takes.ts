// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Recordings whose answer lies inside a bar. An analyzer reading covers whole
 * bars, so these show whether a model can still find it (say, by playing part
 * of a bar) or needs a finer reading.
 */

import { type Client } from "@modelcontextprotocol/sdk/client/index.js";
import { addMeasuredTake, type Take } from "../helpers/measured-take.ts";

// The recordings land after the Set's four MIDI tracks and the Producer Pal
// track.
export const TAKE_1 = "t5";
export const TAKE_2 = "t6";

// Eight bars of 4/4 at 120 BPM, the eval Sets' tempo.
export const SECONDS = 16;
export const BEAT_SECONDS = 0.5;
export const BAR_SECONDS = 2;

// The loud hit: not on a downbeat, and not in the first or last bar.
export const LOUD_BAR = 6;
export const LOUD_BEAT = 3;
/** How far the loud hit is over the others. */
export const LOUD_DB = 8;
/** How far each level-shape take moves within a bar. */
export const SHAPE_DB = 9;

const LOUD_INDEX = (LOUD_BAR - 1) * 4 + LOUD_BEAT - 1;

// The analyzer measures in slices of about 100 ms that start on each beat, so a
// hit right on the beat could straddle two of them.
const HIT_DELAY = 0.03;

// The names say nothing about the sound: the model has to measure it.
const HITS: Take = {
  name: "Take 1",
  path: TAKE_1,
  file: "take-1.wav",
  sampleAt: hitsAt,
};
const SHAPES: Take[] = [
  { name: "Take 1", path: TAKE_1, file: "take-1.wav", sampleAt: risingAt },
  { name: "Take 2", path: TAKE_2, file: "take-2.wav", sampleAt: fallingAt },
];

/**
 * Add an eight-bar recording of a hit on every beat, with a PPal Analyzer. One
 * hit is louder than the rest.
 * @param client - The MCP client
 */
export async function addLoudHitTake(client: Client): Promise<void> {
  await addMeasuredTake(client, HITS, SECONDS);
}

/**
 * Add two eight-bar recordings of a held note, each with a PPal Analyzer. One
 * rises through every bar and the other falls. Each is the other played
 * backwards within the bar, so their whole-bar readings match.
 * @param client - The MCP client
 */
export async function addLevelShapeTakes(client: Client): Promise<void> {
  for (const take of SHAPES) {
    await addMeasuredTake(client, take, SECONDS);
  }
}

/**
 * A short low thump on every beat, peaking near -12 dBFS. The one at
 * `LOUD_BAR`|`LOUD_BEAT` is `LOUD_DB` louder.
 * @param t - Time in seconds
 * @returns The sample
 */
export function hitsAt(t: number): number {
  const since = (t % BEAT_SECONDS) - HIT_DELAY;

  if (since < 0) {
    return 0;
  }

  const loud = Math.floor(t / BEAT_SECONDS) === LOUD_INDEX;
  const level = 0.25 * (loud ? 10 ** (LOUD_DB / 20) : 1);
  const rise = Math.min(1, since / 0.001);

  return (
    level * rise * Math.exp(-since / 0.03) * Math.sin(2 * Math.PI * 200 * since)
  );
}

/**
 * A held low A that rises by `SHAPE_DB` through every bar, then drops back at
 * the bar line.
 * @param t - Time in seconds
 * @returns The sample
 */
export function risingAt(t: number): number {
  return heldNote(t, (t % BAR_SECONDS) / BAR_SECONDS);
}

/**
 * The same note, falling by `SHAPE_DB` through every bar.
 * @param t - Time in seconds
 * @returns The sample
 */
export function fallingAt(t: number): number {
  return heldNote(t, 1 - (t % BAR_SECONDS) / BAR_SECONDS);
}

// `level` runs from 0 (quietest) to 1. Every partial is at a zero crossing on
// the bar line, so the jump in level there doesn't click.
function heldNote(t: number, level: number): number {
  const gain = 10 ** ((SHAPE_DB * (level - 1)) / 20);
  const phase = 2 * Math.PI * 110 * t;

  return (
    0.4 *
    gain *
    (Math.sin(phase) + Math.sin(2 * phase) / 2 + Math.sin(3 * phase) / 4)
  );
}
