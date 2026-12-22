// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { abletonBeatsToBarBeat } from "#src/notation/barbeat/time/barbeat-time.ts";
import { songPositionToBeats } from "#src/tools/shared/locator/song-position.ts";
import { songMeter } from "#src/tools/shared/validation/helpers/song-meter.ts";
import { type TimelinePlan } from "../arrangement-playback.ts";

/** Where a play-arrangement stops by itself, and where it begins. */
export interface ArrangementEnd {
  endBeats: number;
  fromBeats: number;
}

/**
 * Resolve where a play-arrangement is to stop by itself, writing nothing. An
 * end the playhead can't reach refuses the call: one not after the start, or
 * one the loop would wrap before.
 * @param liveSet - The live_set object
 * @param endTime - Song position, bar|beat or `loc:<name>`
 * @param plan - The call's timeline, resolved
 * @returns The end and the start in beats, or undefined when no end was given
 */
export function planArrangementEnd(
  liveSet: LiveAPI,
  endTime: string | undefined,
  plan: TimelinePlan,
): ArrangementEnd | undefined {
  if (endTime == null) {
    return undefined;
  }

  const { numerator, denominator } = songMeter();
  const barBeat = (beats: number): string =>
    abletonBeatsToBarBeat(beats, numerator, denominator);
  const endBeats = songPositionToBeats(liveSet, endTime, {
    paramName: "endTime",
    timeSigNumerator: numerator,
    timeSigDenominator: denominator,
  });
  const fromBeats =
    plan.startTimeBeats ?? (liveSet.getProperty("start_time") as number);

  if (endBeats <= fromBeats) {
    throw new Error(
      `endTime ${endTime} is not after the start position ${barBeat(fromBeats)}`,
    );
  }

  const loopEnd = loopEndAhead(liveSet, plan, fromBeats);

  if (loopEnd != null && endBeats >= loopEnd) {
    throw new Error(
      `endTime ${endTime} is not before the loop end ${barBeat(loopEnd)}, so playback would loop back before stopping; send loop:false`,
    );
  }

  return { endBeats, fromBeats };
}

/**
 * @param liveSet - The live_set object
 * @param plan - The call's timeline, resolved
 * @param fromBeats - Where playback begins
 * @returns The loop end playback will wrap at, or undefined when it won't
 */
function loopEndAhead(
  liveSet: LiveAPI,
  plan: TimelinePlan,
  fromBeats: number,
): number | undefined {
  // A refused loop plan writes nothing, so the loop stays as Live has it.
  const write = plan.loop?.refusal == null ? plan.loop : null;
  const on = write?.loop ?? (liveSet.getProperty("loop") as number) > 0;

  if (!on) {
    return undefined;
  }

  const loopEnd =
    write?.plan == null
      ? (liveSet.getProperty("loop_start") as number) +
        (liveSet.getProperty("loop_length") as number)
      : write.plan.startBeats + write.plan.lengthBeats;

  return fromBeats < loopEnd ? loopEnd : undefined;
}
