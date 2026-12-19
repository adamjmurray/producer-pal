// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A copy that starts partway into its source: a whole copy is made in the
// holding area, trimmed back and front, and moved into place. A length past
// what was left of the clip is grown there, a looping clip repeating its loop.

import { SAME_TIME_EPSILON } from "#src/shared/config.ts";
import { type ScratchClipContext } from "#src/tools/shared/arrangement/helpers/scratch-clips.ts";
import { appendDetail } from "#src/tools/shared/helpers/entry-details.ts";
import { type SongMeter } from "#src/tools/shared/validation/helpers/song-meter.ts";
import { finishCopy, type MinimalClipInfo } from "../../minimal-clip-info.ts";
import { copyLengthBeats, lengthenCopy } from "../arrangement-length.ts";
import {
  stampAutomation,
  stampsLane,
} from "../lane-automation/stamp-automation.ts";
import { withPlayableSource } from "./range-source.ts";
import { crossedNotes, stageAndPlace } from "./range-staging.ts";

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
  /** A whole clip cut short, not a range (see RangeEdges) */
  whole?: boolean;
  /** The song's meter, which a lengthened copy is resized in */
  meter: SongMeter;
  name?: string;
  color?: string;
  /** What re-creating a take-lane source lost, added to */
  losses?: string[];
  /** Where to say a scratch clip couldn't be removed; unset warns */
  report?: (message: string) => void;
  context: Partial<ToolContext & ScratchClipContext>;
}

/**
 * Copy a clip to the arrangement from partway in. A session clip's automation
 * is written to the track's lane for the span first (see stamp-automation.ts),
 * since the copy made in the holding area would write it there. A take-lane
 * source is cut from a stand-in re-created on the main lane.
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
  const { track, startBeats, name, color, context } = request;
  // The stand-in, if any, is gone before the copy is grown.
  const { placed, keptBeats, crossed, problem } = withPlayableSource(
    {
      source: from,
      track,
      clearBeats: startBeats + lengthBeats,
      toTakeLane: false,
      losses: request.losses ?? [],
      report: request.report,
      context,
    },
    (playable, past) =>
      stageAndPlace(playable, lengthBeats, { ...request, past }),
  );
  const copy =
    lengthBeats > keptBeats + SAME_TIME_EPSILON
      ? await lengthenCopy(
          track,
          placed.id,
          lengthBeats,
          request.meter.numerator,
          request.meter.denominator,
          name,
          color,
          context,
        )
      : finishCopy(placed, name, color);

  if (copy != null) {
    if (problem != null) {
      appendDetail(copy, problem);
    }

    for (const note of crossedNotes(crossed)) {
      appendDetail(copy, note);
    }
  }

  return copy;
}
