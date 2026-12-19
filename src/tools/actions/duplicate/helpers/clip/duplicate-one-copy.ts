// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { errorMessage } from "#src/shared/error-message.ts";
import {
  isTakeLaneClip,
  type ArrangementTrack,
  type ResolvedTakeLane,
} from "#src/tools/shared/arrangement/helpers/take-lanes.ts";
import { type LaneLedger } from "#src/tools/shared/arrangement/helpers/arrangement-lane-ledger.ts";
import { duplicateClipToArrangement } from "./duplicate-clip-to-arrangement.ts";
import { noteCopyEffects } from "../minimal-clip-info.ts";
import {
  changedBefore,
  clearedBefore,
  copiedIds,
  copyClearingAsync,
  copyReach,
  mainLaneOf,
  takeLaneOf,
  type CopyLane,
} from "./overwrites/copy-overwrites.ts";
import { copyLengthBeats } from "./arrangement-length.ts";
import { copySpanBeats, recreatedCutShort } from "./plan/copy-plan.ts";
import { recreateCopy } from "./recreate-copy.ts";
import { sourceStartOffset } from "./source-range/source-start-offset.ts";

/** What one copy attempt produced: the clip (with a detail when it isn't quite
 * what was asked for), or why there is none. */
export type CopyAttempt =
  | { copy: object; refused?: undefined; cleared?: undefined }
  | {
      copy?: undefined;
      refused: string;
      cleared?: string;
      /** The copy changed the Set before it failed; `refused` says how */
      changed?: true;
    };

export interface CopyOptions {
  target: ArrangementTrack;
  startBeats: number;
  /** The take lane the copy lands on, made when it isn't there yet */
  laneFor: () => ResolvedTakeLane;
  object: LiveAPI;
  id: string;
  name: string | undefined;
  color: string | undefined;
  arrangementLength: string | undefined;
  /** Where in the clip the copy starts, when not its start */
  sourceStart?: string;
  songTimeSigNumerator: number;
  songTimeSigDenominator: number;
  context: Partial<ToolContext>;
  /** The destination tracks, keyed by index; holds the copy's own */
  tracks: Map<number, LiveAPI>;
  /** The call's arrangement lanes, shared by every copy */
  ledger: LaneLedger;
}

/**
 * Makes one arrangement copy, on a take lane or the main lane. A throw before
 * the copy exists is the destination's refusal, so the other destinations still
 * land. The steps after it report on the copy's own entry instead of throwing.
 * @param options - Everything the copy needs
 * @returns The created clip, or why this destination got none
 */
export async function duplicateOneCopy(
  options: CopyOptions,
): Promise<CopyAttempt> {
  try {
    return await copyAtDestination(options);
  } catch (error) {
    // A copy that cleared clips or wrote the lane before it threw changed the
    // Set: the entry says so, and isn't a skip.
    const cleared = clearedBefore(error);

    return {
      refused: errorMessage(error),
      ...(cleared != null && { cleared }),
      ...(changedBefore(error) && { changed: true as const }),
    };
  }
}

// --- Helpers below main exports ---

/**
 * Routes one copy to the way its destination and source need.
 * @param options - Everything the copy needs
 * @returns The created clip, or why this destination got none
 */
async function copyAtDestination(options: CopyOptions): Promise<CopyAttempt> {
  const { target, startBeats, object, id, tracks } = options;

  // Read before anything is made: a position the clip never plays makes no lane.
  const offsetBeats =
    options.sourceStart != null &&
    (target.takeLane != null || isTakeLaneClip(object))
      ? sourceStartOffset(object, options.sourceStart)
      : 0;

  if (target.takeLane != null) {
    const resolved = options.laneFor();

    return await clearingCopy(
      options,
      takeLaneOf(target.trackIndex, resolved.laneIndex, resolved.lane),
      () => recreateCopy(options, resolved.lane, "take-lane", offsetBeats),
    );
  }

  const track = tracks.get(target.trackIndex) as LiveAPI;
  const mainLane = mainLaneOf(target.trackIndex, track);

  // Main-lane destination with a take-lane source: duplicate_clip_to_arrangement
  // silently no-ops on a take-lane source id (see take-lanes.ts header),
  // so re-create it here instead.
  if (isTakeLaneClip(object)) {
    return await clearingCopy(options, mainLane, () =>
      recreateCopy(options, track, "promoted", offsetBeats),
    );
  }

  return await clearingCopy(options, mainLane, () =>
    duplicateClipToArrangement(
      id,
      startBeats,
      target.trackIndex,
      options.name,
      options.color,
      options.arrangementLength,
      options.songTimeSigNumerator,
      options.songTimeSigDenominator,
      options.context,
      object,
      tracks,
      options.sourceStart,
    ),
  );
}

/**
 * Runs one copy and says on its entry what it did to the clips already on its
 * lane. A copy that made nothing may still have cleared its range first, so the
 * refusal says so too.
 * @param options - Everything the copy needs
 * @param where - The lane the copy writes to
 * @param write - Makes the copy
 * @returns The copy attempt, with what it cleared added
 */
async function clearingCopy(
  options: CopyOptions,
  where: CopyLane,
  write: () => CopyAttempt | Promise<CopyAttempt>,
): Promise<CopyAttempt> {
  const { object, startBeats } = options;
  const toTakeLane = options.target.takeLane != null;
  // A re-created copy is made at the source's length and resized after, unless
  // it is asked for less, which cuts it first.
  const spanBeats = copySpanBeats(
    object,
    options.arrangementLength,
    options.songTimeSigNumerator,
    options.songTimeSigDenominator,
    toTakeLane,
    options.sourceStart,
  );
  const cutShort = recreatedCutShort(
    object,
    options.arrangementLength,
    options.songTimeSigNumerator,
    options.songTimeSigDenominator,
    toTakeLane,
  );
  // A copy from partway in, or one cut short, never lands at the source's whole
  // length.
  const sourceBeats =
    options.sourceStart == null && !cutShort
      ? copyLengthBeats(object)
      : spanBeats;
  const { made, cleared } = await copyClearingAsync(
    options.ledger,
    where,
    copyReach(startBeats, sourceBeats, spanBeats),
    write,
    ({ copy }) => (copy == null ? [] : copiedIds(copy)),
  );

  if (cleared == null) {
    return made;
  }

  // Nothing landed, but the range was cleared: the entry still reports it.
  if (made.copy == null) {
    return { refused: made.refused, cleared };
  }

  noteCopyEffects(made.copy, cleared);

  return made;
}
