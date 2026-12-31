// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { SAME_TIME_EPSILON } from "#src/shared/config.ts";
import { type EnvelopeReadResult } from "../remote-script-envelope-contract.ts";

/** A stretch of a clip's content, in clip beats. */
export interface BeatSpan {
  from: number;
  to: number;
}

/** The value an envelope is held against. */
export interface HeldValue {
  value: number;
  /** How far off still counts as on it */
  tolerance: number;
}

/** A stretch of an envelope, and whether it keeps to the held value. */
interface Stretch extends BeatSpan {
  held: boolean;
}

/**
 * Whether an envelope leaves a value anywhere in the parts of the clip that
 * play. A ramp that is only partly inside one counts as leaving it.
 * @param read - What the read route returned for the whole envelope
 * @param held - The value it may be holding
 * @param spans - The parts that play; none for the whole clip
 * @returns True or false, or null when the events don't settle it
 */
export function envelopeMoves(
  read: EnvelopeReadResult,
  held: HeldValue,
  spans: readonly BeatSpan[],
): boolean | null {
  const stretches = stretchesOf(read.events ?? [], held);
  const last = stretches.at(-1);

  if (last == null) {
    return null;
  }

  const played =
    spans.length === 0 ? [{ from: -Infinity, to: Infinity }] : spans;

  // Past the last event a cut-off read returned, anything may follow.
  const known = read.truncated === true ? stretches.slice(0, -1) : stretches;

  if (known.some((part) => !part.held && playedIn(part, played))) {
    return true;
  }

  return read.truncated === true && playedIn(last, played) ? null : false;
}

// --- Helpers below main exports ---

/**
 * Cut an envelope at its events. It holds its first value before them and its
 * last one after. A ramp or curve between two never passes either's value, so
 * it holds a value only when both do.
 * @param events - The events, in time order
 * @param held - The value it may be holding
 * @returns The stretches, in order; none without events
 */
function stretchesOf(
  events: readonly { time: number; value: number }[],
  held: HeldValue,
): Stretch[] {
  const stretches: Stretch[] = [];
  let from = -Infinity;
  let heldBefore = true;

  for (const { time, value } of events) {
    const heldHere = Math.abs(value - held.value) <= held.tolerance;

    stretches.push({
      from,
      to: time,
      held: heldHere && heldBefore,
    });
    from = time;
    heldBefore = heldHere;
  }

  return stretches.length === 0
    ? []
    : [...stretches, { from, to: Infinity, held: heldBefore }];
}

/**
 * @param part - A stretch of the envelope
 * @param played - The parts of the clip that play
 * @returns Whether any of it plays, touching at an edge aside
 */
function playedIn(part: BeatSpan, played: readonly BeatSpan[]): boolean {
  return played.some(
    ({ from, to }) =>
      Math.min(part.to, to) - Math.max(part.from, from) > SAME_TIME_EPSILON,
  );
}
