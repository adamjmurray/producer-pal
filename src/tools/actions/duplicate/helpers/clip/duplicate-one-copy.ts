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
import { joinDetails } from "#src/tools/shared/helpers/entry-details.ts";
import { duplicateClipToArrangement } from "./duplicate-clip-to-arrangement.ts";
import { noteCopyEffects, withLandedColor } from "../minimal-clip-info.ts";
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
import { copyLengthBeats, resizeCopy } from "./arrangement-length.ts";
import { copySpanBeats } from "./copy-plan.ts";
import {
  PartialRecreateError,
  recreateClip,
  recreatedClipLosses,
  recreateLossesNote,
} from "#src/tools/shared/clip/recreate-clip.ts";
import { isSpanLoss } from "#src/tools/shared/clip/arrangement-span.ts";
import { withoutWriteEffects } from "#src/tools/shared/arrangement/helpers/arrangement-write-effects.ts";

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

  // A lane copy is re-created from the whole clip, which has no range to give.
  if (
    options.sourceStart != null &&
    (target.takeLane != null || isTakeLaneClip(object))
  ) {
    return {
      refused:
        "sourceStart can't cut a take-lane copy: copy the range to a main lane first",
    };
  }

  if (target.takeLane != null) {
    const resolved = options.laneFor();

    return await clearingCopy(
      options,
      takeLaneOf(target.trackIndex, resolved.laneIndex, resolved.lane),
      () => recreateCopy(options, resolved.lane, "take-lane"),
    );
  }

  const track = tracks.get(target.trackIndex) as LiveAPI;
  const mainLane = mainLaneOf(target.trackIndex, track);

  // Main-lane destination with a take-lane source: duplicate_clip_to_arrangement
  // silently no-ops on a take-lane source id (see take-lanes.ts header),
  // so re-create it here instead.
  if (isTakeLaneClip(object)) {
    return await clearingCopy(options, mainLane, () =>
      recreateCopy(options, track, "promoted"),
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
  // A re-created copy lands at the source's length before it is resized, so
  // the copy may reach either.
  const spanBeats = copySpanBeats(
    object,
    options.arrangementLength,
    options.songTimeSigNumerator,
    options.songTimeSigDenominator,
    options.target.takeLane != null,
    options.sourceStart,
  );
  // A copy from partway in never lands at the source's whole length.
  const sourceBeats =
    options.sourceStart == null ? copyLengthBeats(object) : spanBeats;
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

/**
 * Re-creates one copy, then resizes it to any arrangementLength sent. A refusal
 * goes on the destination's own entry so the rest of a multi-position call
 * still lands.
 *
 * A failure after the clip was created still leaves a real, partial clip at
 * the destination ({@link PartialRecreateError}), which says so: reporting the
 * create as "failed" would be wrong when something is actually there. Unlike
 * the move path this feeds into no delete, so there's no "original was kept"
 * half to add — the source was never at risk.
 * @param options - Everything the copy needs
 * @param destination - The TakeLane, or the Track for a promoted copy
 * @param kind - What to call this copy in the reason
 * @returns The created clip, or why this destination got none
 */
async function recreateCopy(
  options: CopyOptions,
  destination: LiveAPI,
  kind: "take-lane" | "promoted",
): Promise<CopyAttempt> {
  // Seeded with what a re-create is known to cost this source, then added to
  // with anything the copy itself turned out to lose.
  const losses = recreatedClipLosses(options.object);
  let clip: LiveAPI;

  try {
    clip = recreateClip(
      options.object,
      destination,
      options.startBeats,
      options.name,
      options.color,
      losses,
      options.context,
    );
  } catch (error) {
    // A real clip is there, so it is reported — with what it cost. Calling it a
    // refusal would lose a clip the caller has to know about.
    if (error instanceof PartialRecreateError) {
      return {
        copy: withLandedColor(error.partialClip, options.color, (landed) =>
          joinDetails([
            `the ${kind} copy is incomplete (${error.message})`,
            options.arrangementLength == null ? undefined : "not resized",
            landed,
          ]),
        ),
      };
    }

    return {
      refused: `the ${kind} copy failed: ${errorMessage(error)}`,
    };
  }

  const resized =
    options.arrangementLength == null
      ? null
      : await resizeRecreatedCopy(clip, options.arrangementLength, options);
  // The source's length no longer matters once the copy is sized as asked.
  const kept =
    resized == null ? losses : losses.filter((loss) => !isSpanLoss(loss));

  // The clip exists, so a failure describing it is on its entry, not a refusal.
  return {
    copy: withLandedColor(clip, options.color, (landed) =>
      joinDetails([landedNote(kind, kept), resized?.detail, landed]),
    ),
  };
}

/**
 * Resize a re-created copy the way update-clip resizes any arrangement clip.
 * What the resize overwrote is left out: the call's ledger reports it for the
 * whole copy.
 * @param clip - The copy
 * @param arrangementLength - The length asked for
 * @param options - Everything the copy needs
 * @returns What the resize said about the copy
 */
async function resizeRecreatedCopy(
  clip: LiveAPI,
  arrangementLength: string,
  options: CopyOptions,
): Promise<{ detail?: string }> {
  const [entry] = await resizeCopy(
    clip.id,
    arrangementLength,
    undefined,
    undefined,
    options.context,
  );

  return { detail: withoutWriteEffects(entry?.detail) };
}

/**
 * How a re-created copy got where it is, and what that cost. Live's arrangement
 * duplicate can make neither move, so the copy's own entry says so.
 * @param kind - Which re-create this was
 * @param losses - What the re-create lost
 * @returns The note for the entry
 */
function landedNote(kind: "take-lane" | "promoted", losses: string[]): string {
  const cost = recreateLossesNote(losses);

  return kind === "take-lane"
    ? `re-created on the take lane${cost}`
    : `promoted to the main lane by re-creating it${cost}`;
}
