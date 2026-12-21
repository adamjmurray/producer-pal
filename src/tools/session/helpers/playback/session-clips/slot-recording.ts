// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { durationToAbletonBeats } from "#src/notation/barbeat/time/barbeat-time.ts";
import { errorMessage } from "#src/shared/error-message.ts";
import { ignoredText } from "#src/shared/max/ignored-wording.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { paramWasSent } from "#src/tools/shared/schema/refuse-params-outside-action.ts";
import { refuseEmptyLength } from "#src/tools/shared/schema/refuse-empty-length.ts";
import { songMeter } from "#src/tools/shared/validation/helpers/song-meter.ts";
import { type ListArg } from "#src/tools/shared/validation/lists/list-lengths.ts";
import {
  splitList,
  wholeValue,
} from "#src/tools/shared/validation/lists/list-pairing.ts";
import {
  type ClipSlotPosition,
  isReturnSlotPosition,
  type ReturnSlotPosition,
} from "#src/tools/shared/validation/position-parsing.ts";
import {
  type Step,
  type Target,
} from "#src/tools/shared/write-pipeline/write-pipeline-types.ts";
import { canBeArmed } from "#src/tools/track/update/helpers/track-switch-updates.ts";

const SLOT_RECORD_LENGTH = "slotRecordLength";

export const NO_CLIP_TO_PLAY = "no clip to play";

const RECORDING_STARTED = "recording started";

/** How long one slot records: as the caller wrote it, and in beats. */
export interface SlotRecordLength {
  length: string;
  beats: number;
  /** Sent in a per-slot list, not as one value for every slot */
  perSlot: boolean;
}

/**
 * Refuses slotRecordLength without record: true, which alone decides that an
 * empty slot records.
 * @param args - The args as sent
 * @param args.record - Whether the call records
 * @param args.slotRecordLength - How long each empty slot records
 * @throws Error when a length is sent without record: true
 */
export function refuseSlotRecordLengthWithoutRecord(args: {
  record?: boolean;
  slotRecordLength?: string;
}): void {
  if (paramWasSent(args.slotRecordLength) && args.record !== true) {
    throw new Error(
      `${SLOT_RECORD_LENGTH} is only for record: true. Add record: true or drop ${SLOT_RECORD_LENGTH}.`,
    );
  }
}

/**
 * The lists a play-session-clips call pairs with its slots, for the pipeline's
 * length check.
 * @param slots - Every slot the call named, skips included
 * @param value - slotRecordLength as sent
 * @returns The lists to compare, none when no length was sent
 */
export function slotRecordListArgs(
  slots: Array<Target<unknown>>,
  value: string | undefined,
): ListArg[] {
  if (value == null) {
    return [];
  }

  const params = [
    ...new Set(slots.map(({ named }) => named.sent ?? named.param)),
  ];

  return [
    { param: params.join(" and "), count: slots.length, noun: "slot" },
    { param: SLOT_RECORD_LENGTH, value, noun: "length" },
  ];
}

/**
 * How long each slot records, one per slot named: a lone value covers them
 * all. Read in the song meter, which the new clip takes.
 * @param value - slotRecordLength as sent
 * @param count - How many slots the call named
 * @returns One length per slot, or nothing when none was sent
 * @throws Error when a length can't be read or spans nothing
 */
export function slotRecordLengths(
  value: string | undefined,
  count: number,
): SlotRecordLength[] | undefined {
  if (!paramWasSent(value) || value == null) {
    return undefined;
  }

  const { numerator, denominator } = songMeter();
  const lengths = (
    splitList(value, count, SLOT_RECORD_LENGTH) ?? [wholeValue(value)]
  ).map((length) => {
    let beats: number;

    try {
      beats = durationToAbletonBeats(length, numerator, denominator);
    } catch (error) {
      throw new Error(`${SLOT_RECORD_LENGTH}: ${errorMessage(error)}`, {
        cause: error,
      });
    }

    refuseEmptyLength(length, beats, SLOT_RECORD_LENGTH);

    return { length, beats, perSlot: false };
  });

  return lengths.length === 1
    ? Array.from({ length: count }, () => lengths[0] as SlotRecordLength)
    : lengths.map((length) => ({ ...length, perSlot: true }));
}

/**
 * Why an empty slot won't record, or nothing when firing it records. Firing an
 * empty slot on a track that isn't armed records nothing and stops whatever
 * the track plays, so it is skipped. Producer Pal never arms a track. One that
 * can't be armed (a group track) has nothing to play, as without record.
 * @param position - The slot's place on the session grid
 * @returns The skip, or undefined when the slot records
 */
export function emptySlotSkip(
  position: ClipSlotPosition | ReturnSlotPosition,
): string | undefined {
  // Nothing is known of recording into a return track's slot.
  if (isReturnSlotPosition(position)) {
    return NO_CLIP_TO_PLAY;
  }

  const track = LiveAPI.from(livePath.track(position.trackIndex));

  // Reading arm on a track that can't be armed warns.
  if (!canBeArmed(track)) {
    return NO_CLIP_TO_PLAY;
  }

  return (track.getProperty("arm") as number) > 0
    ? undefined
    : "empty slot not recorded: its track isn't armed";
}

/**
 * Fire an empty slot on an armed track, which records into it: for the length
 * given, after which Live plays the new clip, or until something stops it.
 * The new clip isn't read back: a read after a write in one request is stale.
 * @param slot - The clip slot
 * @param length - How long it records, when the call said
 * @param step - The slot's step in the call
 * @returns What the slot is doing, for its entry
 */
export function recordIntoSlot(
  slot: LiveAPI,
  length: SlotRecordLength | undefined,
  step: Pick<Step<unknown>, "call" | "coverLanded">,
): string {
  if (length == null) {
    slot.call("fire");
  } else {
    slot.call("fire", length.beats);
  }

  step.call.landed(RECORDING_STARTED);
  step.coverLanded();

  return length == null
    ? "recording until stopped"
    : `recording ${length.length}, then plays it`;
}

/**
 * What a fired slot that didn't record says of a length sent for it. Only a
 * per-slot list names one: a lone value was meant for the empty slots.
 * @param length - The length for this slot, when one was sent
 * @param hasClip - Whether the slot holds a clip (else it's a group track's)
 * @returns The ignored line, or nothing when no length applied
 */
export function ignoredRecordLength(
  length: SlotRecordLength | undefined,
  hasClip: boolean,
): string | undefined {
  if (length?.perSlot !== true) {
    return undefined;
  }

  return ignoredText(
    SLOT_RECORD_LENGTH,
    hasClip
      ? "the slot has a clip, which plays"
      : "a group track's slot doesn't record",
  );
}
