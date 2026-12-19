// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A range copy cuts its piece with Live's arrangement duplicate, which can't
// copy a take-lane clip, and which writes a session clip's automation into the
// track's lane. So the piece is cut from a stand-in that plays as the source
// does, and the stand-in is removed before anything else happens.

import { errorMessage } from "#src/shared/error-message.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { holdingAreaStartOnTrack } from "#src/tools/shared/arrangement/arrangement-duplicate-workaround.ts";
import { isTakeLaneClip } from "#src/tools/shared/arrangement/helpers/take-lanes.ts";
import {
  openScratchSlot,
  removeSessionClip,
  removeTempArrangementClip,
  type ScratchClipContext,
} from "#src/tools/shared/arrangement/helpers/scratch-clips.ts";
import { isSpanLoss } from "#src/tools/shared/clip/arrangement-span.ts";
import {
  PartialRecreateError,
  recreateClip,
} from "#src/tools/shared/clip/recreate-clip.ts";
import { copyClipToSlot } from "#src/tools/shared/clip/copy-clip-to-slot.ts";
import { stampsLane } from "../lane-automation/stamp-automation.ts";
import { withScratchReporter } from "./range-staging.ts";

/** The clip a range is cut from, and where the stand-in for it would go. */
export interface PlayableSource {
  source: LiveAPI;
  /** The destination track: its main lane holds a take-lane stand-in */
  track: LiveAPI;
  /** The right edge of where the copy lands; the stand-in is put past it */
  clearBeats: number;
  /** Whether the copy is re-created on a take lane, which carries no lane
   * automation of its own, so a session clip's envelopes only get in the way */
  toTakeLane: boolean;
  /** What re-creating a take-lane source lost, added to */
  losses: string[];
  /** Where to say a scratch clip couldn't be removed; unset warns */
  report?: (message: string) => void;
  context: Partial<ToolContext & ScratchClipContext>;
}

/**
 * Run `use` with a clip the range can be cut from, then remove it. `use` is also
 * told a beat to stay past when staging, which the stand-in's end is. A take-lane
 * source is re-created on the track's main lane for it. A session clip's
 * envelopes are cleared on a scratch copy when the copy goes to a take lane;
 * to the main lane the caller's automation stamping already does that. Any
 * other source is its own.
 *
 * `use` must not await: the holding area it stages in is read from the track as
 * it is now (see holdingAreaStartOnTrack).
 * @param request - The source, and where its copy is headed
 * @param use - Cuts the range from the clip it is handed
 * @returns What `use` returns
 */
export function withPlayableSource<T>(
  request: PlayableSource,
  use: (playable: LiveAPI, past: number) => T,
): T {
  const { source } = request;
  const report = request.report ?? request.context.reportScratch;

  if (isTakeLaneClip(source)) {
    return withStandIn(request, report, use);
  }

  if (request.toTakeLane && stampsLane(source)) {
    return withEnvelopeFreeCopy(request, report, use);
  }

  return use(source, 0);
}

// --- Helpers below main exports ---

/**
 * @param request - The take-lane source, and where its copy is headed
 * @param report - Where to say a scratch clip couldn't be removed
 * @param use - Cuts the range from the stand-in
 * @returns What `use` returns
 */
function withStandIn<T>(
  request: PlayableSource,
  report: ((message: string) => void) | undefined,
  use: (playable: LiveAPI, past: number) => T,
): T {
  const { source, track, context } = request;
  // Well past the copy, so it can't be where the copy lands.
  const at = holdingAreaStartOnTrack(track, request.clearBeats, context);
  let standIn: LiveAPI;
  const lost: string[] = [];

  try {
    standIn = recreateClip(
      source,
      track,
      at,
      undefined,
      undefined,
      lost,
      withScratchReporter(context, report),
    );
    // The stand-in's own length says nothing of the copy's.
    request.losses.push(...lost.filter((loss) => !isSpanLoss(loss)));
  } catch (error) {
    // A half-made stand-in is no use to anyone.
    if (error instanceof PartialRecreateError) {
      removeTempArrangementClip(track, error.partialClip.id, report);
    }

    throw new Error(
      `couldn't read the range off the take-lane clip: ${errorMessage(error)}`,
      { cause: error },
    );
  }

  try {
    return use(standIn, standIn.getProperty("end_time") as number);
  } finally {
    removeTempArrangementClip(track, standIn.id, report);
  }
}

/**
 * @param request - The session source, and where its copy is headed
 * @param report - Where to say a scratch clip couldn't be removed
 * @param use - Cuts the range from the scratch copy
 * @returns What `use` returns
 */
function withEnvelopeFreeCopy<T>(
  request: PlayableSource,
  report: ((message: string) => void) | undefined,
  use: (playable: LiveAPI, past: number) => T,
): T {
  const { source, track } = request;
  const scratch = openScratchSlot(track, report);

  try {
    const copy = copyClipToSlot(
      LiveAPI.from(
        livePath
          .track(source.trackIndex as number)
          .clipSlot(source.sceneIndex as number),
      ),
      scratch.slot,
    );

    if (copy == null) {
      throw new Error(
        "Live made no scratch copy of the clip to take its automation off",
      );
    }

    copy.call("clear_all_envelopes");

    return use(copy, 0);
  } finally {
    removeSessionClip(scratch, report);
  }
}
