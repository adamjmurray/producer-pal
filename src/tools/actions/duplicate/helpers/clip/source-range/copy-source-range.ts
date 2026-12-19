// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A copy that starts partway into its source: a whole copy is made in the
// holding area, trimmed back and front, and moved into place. A length past
// what was left of the clip is grown there, a looping clip repeating its loop.

import { SAME_TIME_EPSILON } from "#src/shared/config.ts";
import { createShortenedClipInHolding } from "#src/tools/shared/arrangement/arrangement-holding-clip.ts";
import {
  holdingAreaStartOnTrack,
  moveClipFromHolding,
} from "#src/tools/shared/arrangement/arrangement-duplicate-workaround.ts";
import { firstCutsCrossed } from "#src/tools/shared/arrangement/crossed-notes/arrangement-crossed-notes.ts";
import {
  createAndDeleteTempClip,
  type ScratchClipContext,
} from "#src/tools/shared/arrangement/helpers/scratch-clips.ts";
import { appendDetail } from "#src/tools/shared/helpers/entry-details.ts";
import { toLiveApiId } from "#src/tools/shared/helpers/live-api-values.ts";
import { type SongMeter } from "#src/tools/shared/validation/helpers/song-meter.ts";
import { finishCopy, type MinimalClipInfo } from "../../minimal-clip-info.ts";
import { copyLengthBeats, lengthenCopy } from "../arrangement-length.ts";
import {
  stampAutomation,
  stampsLane,
} from "../lane-automation/stamp-automation.ts";

/** One copy of part of a clip. */
export interface SourceRangeCopy {
  source: LiveAPI;
  track: LiveAPI;
  /** Where the copy lands, in Ableton beats */
  startBeats: number;
  /** Beats of the source's playback the copy leaves off its front */
  offsetBeats: number;
  /** How long the copy is; the rest of the clip when unset */
  lengthBeats?: number;
  /** The song's meter, which a lengthened copy is resized in */
  meter: SongMeter;
  name?: string;
  color?: string;
  context: Partial<ToolContext & ScratchClipContext>;
}

/**
 * Copy a clip to the arrangement from partway in. A session clip's automation
 * is written to the track's lane for the span first (see stamp-automation.ts),
 * since the copy made in the holding area would write it there.
 * @param request - What to copy, and where
 * @returns The copy, or undefined when Live made none
 */
export async function copySourceRange(
  request: SourceRangeCopy,
): Promise<MinimalClipInfo | undefined> {
  const { source, track, startBeats, offsetBeats, context } = request;
  const lengthBeats =
    request.lengthBeats ?? copyLengthBeats(source) - offsetBeats;

  if (!stampsLane(source)) {
    return await placeRange(source, lengthBeats, request);
  }

  return await stampAutomation(
    {
      source,
      track,
      startBeats,
      lengthBeats,
      skipBeats: offsetBeats,
      context,
    },
    (envelopeFree) => placeRange(envelopeFree, lengthBeats, request),
  );
}

// --- Helpers below main exports ---

/**
 * Place the range from a clip that plays as the source does.
 * @param from - The clip to copy: the source, or its envelope-free stand-in
 * @param lengthBeats - How long the copy is
 * @param request - What to copy, and where
 * @returns The copy
 */
async function placeRange(
  from: LiveAPI,
  lengthBeats: number,
  request: SourceRangeCopy,
): Promise<MinimalClipInfo | undefined> {
  const { track, startBeats, offsetBeats, name, color } = request;
  const context = request.context as ScratchClipContext;
  const isMidiClip = from.getProperty("is_midi_clip") === 1;
  const own = copyLengthBeats(from);
  // What the clip still has after the offset; the rest is grown once placed.
  const kept = Math.min(lengthBeats, own - offsetBeats);
  const backTrimmed = offsetBeats + kept < own - SAME_TIME_EPSILON;
  // Read before the trims, which hide the notes they cross.
  const crossed = isMidiClip
    ? firstCutsCrossed(
        from,
        backTrimmed ? [offsetBeats, offsetBeats + kept] : [offsetBeats],
      )
    : [];
  // No await from here to the move: see holdingAreaStartOnTrack.
  const holdingStart = holdingAreaStartOnTrack(
    track,
    startBeats + lengthBeats,
    request.context,
  );
  const { holdingClipId } = createShortenedClipInHolding(
    from,
    track,
    offsetBeats + kept,
    holdingStart,
    isMidiClip,
    context,
  );
  let placed: LiveAPI;

  try {
    createAndDeleteTempClip(
      track,
      holdingStart,
      offsetBeats,
      isMidiClip,
      context,
    );
    placed = moveClipFromHolding(
      holdingClipId,
      track,
      startBeats,
      isMidiClip,
      context,
    );
  } catch (error) {
    // moveClipFromHolding only removes the holding copy once the move landed.
    track.call("delete_clip", toLiveApiId(holdingClipId));

    throw error;
  }

  const copy =
    lengthBeats > kept + SAME_TIME_EPSILON
      ? await lengthenCopy(
          track,
          placed.id,
          lengthBeats,
          request.meter.numerator,
          request.meter.denominator,
          name,
          color,
          request.context,
        )
      : finishCopy(placed, name, color);

  if (copy != null) {
    for (const note of crossedNotes(crossed)) {
      appendDetail(copy, note);
    }
  }

  return copy;
}

/**
 * What the copy's entry says about the notes its edges cut.
 * @param firstCuts - Per crossing note, 0 for the range's start and 1 for its end
 * @returns A note per edge that cut any
 */
function crossedNotes(firstCuts: number[]): string[] {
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
