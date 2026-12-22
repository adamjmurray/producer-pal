// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { paramWasSent } from "#src/tools/shared/schema/refuse-params-outside-action.ts";
import { lengthParamBeats } from "#src/tools/shared/schema/refuse-empty-length.ts";
import { songMeter } from "#src/tools/shared/validation/helpers/song-meter.ts";
import { isReturnSlotPosition } from "#src/tools/shared/validation/position-parsing.ts";
import {
  type Outcome,
  type Target,
} from "#src/tools/shared/write-pipeline/write-pipeline-types.ts";
import { type SlotPayload } from "../session-clips/session-clip-targets.ts";
import { type FiredSlot, type PlayedEnd } from "./played-time.ts";

const END_AFTER = "endAfter";

/** How long the call plays before the transport stops. */
export interface EndAfter {
  length: string;
  beats: number;
  /** The song meter it was read in */
  numerator: number;
  denominator: number;
}

/**
 * Refuses endTime and endAfter together: each stops the transport.
 * @param args - The args as sent
 * @param args.endTime - Where to stop
 * @param args.endAfter - How long to play
 * @throws Error when both are sent
 */
export function refuseEndTimeWithEndAfter(args: {
  endTime?: string;
  endAfter?: string;
}): void {
  if (paramWasSent(args.endTime) && paramWasSent(args.endAfter)) {
    throw new Error(
      `endTime and ${END_AFTER} both stop playback. Drop one of them.`,
    );
  }
}

/**
 * Read endAfter in the song meter.
 * @param value - endAfter as sent
 * @returns The length, or nothing when none was sent
 * @throws Error when it can't be read or spans nothing
 */
export function readEndAfter(value: string | undefined): EndAfter | undefined {
  if (!paramWasSent(value) || value == null) {
    return undefined;
  }

  const { numerator, denominator } = songMeter();

  return {
    length: value,
    beats: lengthParamBeats(value, END_AFTER, numerator, denominator),
    numerator,
    denominator,
  };
}

/**
 * The stop for an endAfter. A call that starts the transport counts from
 * where it starts; one that fires over a playing transport counts once its
 * launches land.
 * @param liveSet - The live_set object
 * @param endAfter - How long to play
 * @param startTimeBeats - Where the call puts the start position, if it does
 * @param launches - The slots to wait for, or null when the call started the
 *   transport
 * @returns The stop to arm
 */
export function planPlayedEnd(
  liveSet: LiveAPI,
  endAfter: EndAfter,
  startTimeBeats: number | undefined,
  launches: FiredSlot[] | null,
): PlayedEnd {
  return {
    length: endAfter.length,
    lengthBeats: endAfter.beats,
    // Unwritten by this call when not given, so the read isn't stale.
    fromBeats:
      launches == null
        ? (startTimeBeats ?? (liveSet.getProperty("start_time") as number))
        : null,
    launches: launches ?? [],
    numerator: endAfter.numerator,
    denominator: endAfter.denominator,
  };
}

/**
 * The slots a session clip fire launched, for the count to wait on. Only a
 * regular track's slot that holds a clip or records: a group track's slot
 * launches the tracks inside it, and nothing is known of how its own track
 * reports that, so it isn't waited on.
 * @param targets - The slots the call named
 * @param outcomes - What became of each
 * @returns One per slot that fired
 */
export function slotLaunches(
  targets: Array<Target<SlotPayload>>,
  outcomes: Outcome[],
): FiredSlot[] {
  return targets.flatMap(({ data }, index) => {
    if (
      outcomes[index] !== "written" ||
      data == null ||
      isReturnSlotPosition(data.position) ||
      !(
        data.record === true ||
        (data.slot.getProperty("has_clip") as number) > 0
      )
    ) {
      return [];
    }

    return [
      {
        trackIndex: data.position.trackIndex,
        slotIndex: data.position.sceneIndex,
      },
    ];
  });
}
