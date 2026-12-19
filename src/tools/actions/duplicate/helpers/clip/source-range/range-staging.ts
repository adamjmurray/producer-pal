// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// The piece of a clip a range copy keeps: a whole copy is made in the holding
// area, trimmed back and front. The piece is then moved into place, or
// re-created on a take lane, which Live's duplicate can't reach.

import { errorMessage } from "#src/shared/error-message.ts";
import { SAME_TIME_EPSILON } from "#src/shared/config.ts";
import { createShortenedClipInHolding } from "#src/tools/shared/arrangement/arrangement-holding-clip.ts";
import {
  holdingAreaStartOnTrack,
  moveClipFromHolding,
} from "#src/tools/shared/arrangement/arrangement-duplicate-workaround.ts";
import { firstCutsCrossed } from "#src/tools/shared/arrangement/crossed-notes/arrangement-crossed-notes.ts";
import {
  createAndDeleteTempClip,
  removeTempArrangementClip,
  type ScratchClipContext,
} from "#src/tools/shared/arrangement/helpers/scratch-clips.ts";
import { toLiveApiId } from "#src/tools/shared/helpers/live-api-values.ts";
import { copyLengthBeats } from "../arrangement-length.ts";

/** Where a range is cut, and what it needs to cut it. */
export interface RangeEdges {
  /** The destination track: its main lane holds the piece while it is made */
  track: LiveAPI;
  /** Where the copy lands, in Ableton beats */
  startBeats: number;
  /** Beats of the source's playback the copy leaves off its front */
  offsetBeats: number;
  /** A beat the holding copy must stay past, for a clip the track's lanes
   * haven't seen yet (a stand-in); 0 for none */
  past: number;
  /** A whole clip cut short, not a range: nothing is trimmed off its front, and
   * the notes its end crosses aren't reported, as for a plain shorter copy */
  whole?: boolean;
  /** Where to say a scratch clip couldn't be removed; unset warns */
  report?: (message: string) => void;
  context: Partial<ToolContext & ScratchClipContext>;
}

/** A trimmed copy of the range, sitting in the holding area. */
export interface StagedRange {
  holdingClipId: string;
  /** Beats of the clip the range keeps; the rest of a longer length is grown */
  keptBeats: number;
  /** Per note the edges cross, 0 for the range's start and 1 for its end */
  crossed: number[];
}

/**
 * The context with a reporter for what a scratch clip or scene can't be removed,
 * so it lands on the copy's entry and not just the console.
 * @param context - The call's context
 * @param report - The copy's reporter, if it has one
 * @returns The context to hand to anything that makes scratch clips
 */
export function withScratchReporter<
  T extends { reportScratch?: (message: string) => void },
>(context: T, report?: (message: string) => void): T {
  return report == null ? context : { ...context, reportScratch: report };
}

/**
 * Make the trimmed copy of a range in the holding area. If the trims fail, the
 * holding copy is removed before the failure goes on. A clip that doesn't reach
 * the range (Live can shorten a re-created stand-in) is refused before anything
 * is made.
 * @param from - The clip to copy: the source, or a stand-in that plays as it does
 * @param lengthBeats - How long the copy is
 * @param edges - Where the range is cut
 * @returns The copy's id, how much of the clip it keeps, and the notes it cut
 */
export function stageInHolding(
  from: LiveAPI,
  lengthBeats: number,
  edges: RangeEdges,
): StagedRange {
  const { track, startBeats, offsetBeats } = edges;
  const context = withScratchReporter(
    edges.context as ScratchClipContext,
    edges.report,
  );
  const isMidiClip = from.getProperty("is_midi_clip") === 1;
  const own = copyLengthBeats(from);

  if (own - offsetBeats <= SAME_TIME_EPSILON) {
    throw new Error(
      "the clip as re-created is shorter than the range's start: Live shortened it",
    );
  }

  // What the clip still has after the offset; the rest is grown once placed.
  const keptBeats = Math.min(lengthBeats, own - offsetBeats);
  const backTrimmed = offsetBeats + keptBeats < own - SAME_TIME_EPSILON;
  // Read before the trims, which hide the notes they cross.
  const crossed =
    isMidiClip && edges.whole !== true
      ? firstCutsCrossed(
          from,
          backTrimmed ? [offsetBeats, offsetBeats + keptBeats] : [offsetBeats],
        )
      : [];
  // No await from here to the move: see holdingAreaStartOnTrack.
  const holdingStart = holdingAreaStartOnTrack(
    track,
    Math.max(startBeats + lengthBeats, edges.past),
    context,
  );
  const { holdingClipId } = createShortenedClipInHolding(
    from,
    track,
    offsetBeats + keptBeats,
    holdingStart,
    isMidiClip,
    context,
  );

  // A cut from the clip's own start has no front to trim.
  if (offsetBeats > SAME_TIME_EPSILON) {
    try {
      createAndDeleteTempClip(
        track,
        holdingStart,
        offsetBeats,
        isMidiClip,
        context,
      );
    } catch (error) {
      removeTempArrangementClip(track, holdingClipId, edges.report);

      throw error;
    }
  }

  return { holdingClipId, keptBeats, crossed };
}

/**
 * Stage a range and move it to where it lands. The holding copy is removed
 * whether or not the move worked. A move that threw after the clip was placed
 * (Live placed it, then the holding copy wouldn't go) still lands the clip, and
 * says so in `problem`.
 * @param from - The clip to copy: the source, or a stand-in that plays as it does
 * @param lengthBeats - How long the copy is
 * @param edges - Where the range is cut
 * @returns The placed clip, how much of the clip it keeps, the notes cut, and
 *   what went wrong after it was placed
 */
export function stageAndPlace(
  from: LiveAPI,
  lengthBeats: number,
  edges: RangeEdges,
): {
  placed: LiveAPI;
  keptBeats: number;
  crossed: number[];
  problem?: string;
} {
  const staged = stageInHolding(from, lengthBeats, edges);
  const context = withScratchReporter(
    edges.context as ScratchClipContext,
    edges.report,
  );
  // A clip already there isn't the copy, even at the same start and length.
  const before = new Set(edges.track.getChildIds("arrangement_clips"));

  try {
    const placed = moveClipFromHolding(
      staged.holdingClipId,
      edges.track,
      edges.startBeats,
      from.getProperty("is_midi_clip") === 1,
      context,
    );

    return { placed, keptBeats: staged.keptBeats, crossed: staged.crossed };
  } catch (error) {
    // moveClipFromHolding only removes the holding copy once the move landed.
    removeTempArrangementClip(edges.track, staged.holdingClipId, edges.report);

    const placed = clipPlacedAt(edges, staged, before);

    if (placed == null) {
      throw error;
    }

    return {
      placed,
      keptBeats: staged.keptBeats,
      crossed: staged.crossed,
      problem: `Live reported an error placing it (${errorMessage(error)})`,
    };
  }
}

/**
 * What the copy's entry says about the notes its edges cut.
 * @param firstCuts - Per crossing note, 0 for the range's start and 1 for its end
 * @returns A note per edge that cut any
 */
export function crossedNotes(firstCuts: number[]): string[] {
  const atStart = firstCuts.filter((cut) => cut === 0).length;
  const atEnd = firstCuts.length - atStart;
  const notes: string[] = [];

  if (atStart > 0) {
    notes.push(
      atStart === 1
        ? "1 note crossed the range's start and is left out"
        : `${atStart} notes crossed the range's start and are left out`,
    );
  }

  if (atEnd > 0) {
    notes.push(
      atEnd === 1
        ? "1 note crossed the range's end and now ends there"
        : `${atEnd} notes crossed the range's end and now end there`,
    );
  }

  return notes;
}

// --- Helpers below main exports ---

/**
 * The clip a move that threw may have placed: one on the track that starts
 * where the copy lands and is as long as the range keeps.
 * @param edges - Where the range is cut
 * @param staged - The holding copy that was being moved
 * @param before - The track's clips before the move
 * @returns The placed clip, or undefined when nothing new is there
 */
function clipPlacedAt(
  edges: RangeEdges,
  staged: StagedRange,
  before: Set<string>,
): LiveAPI | undefined {
  for (const id of edges.track.getChildIds("arrangement_clips")) {
    if (before.has(id)) {
      continue;
    }

    const clip = LiveAPI.from(toLiveApiId(id));
    const start = clip.getProperty("start_time") as number;
    const end = clip.getProperty("end_time") as number;

    if (
      clip.id !== staged.holdingClipId &&
      Math.abs(start - edges.startBeats) < SAME_TIME_EPSILON &&
      Math.abs(end - start - staged.keptBeats) < SAME_TIME_EPSILON
    ) {
      return clip;
    }
  }

  return undefined;
}
