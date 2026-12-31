// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Saying on an arrangement clip's entry what its `envelopes` stamp left
// unwritten (see lane-outcome.ts for how that is found out).

import { type ClipResult } from "#src/tools/clip/helpers/clip-results.ts";
import { appendDetail } from "#src/tools/shared/helpers/entry-details.ts";
import { type LaneCheckContext, laneOutcome } from "./lane-outcome.ts";

/** Why a lane took nothing, and what to do about it. */
export const LOCK_ENVELOPES_CAUSE =
  "Live copied no automation, as it does while Options > Lock Envelopes is on; have the user turn it off, then re-run";

/** What an `envelopes` write says when the stamp wrote nothing. */
export const LANE_NOT_WRITTEN = `not written to the lane: ${LOCK_ENVELOPES_CAUSE}`;

/**
 * After an `envelopes` stamp, count only the lanes that were written, and say
 * which parameters got none.
 * @param entry - The clip's result entry, written to
 * @param stamped - The track, and the scratch clip that was stamped
 * @param stamped.trackIndex - The track
 * @param stamped.carrierId - The scratch session clip, still in its slot
 * @param stamped.lengthBeats - How much of it was stamped, from its start
 * @param context - The call's deadline and who the caller is
 */
export async function checkLaneWritten(
  entry: ClipResult,
  stamped: { trackIndex: number; carrierId: string; lengthBeats: number },
  context: LaneCheckContext,
): Promise<void> {
  if (typeof entry.envelopes !== "number" || entry.envelopes === 0) {
    return;
  }

  const { trackIndex, carrierId, lengthBeats } = stamped;
  // The scratch clip holds exactly the envelopes that were stamped.
  const carrier = {
    trackIndex,
    slot: LiveAPI.from(carrierId).clipSlotIndex as number,
    copiedSpans: () => [{ from: 0, to: lengthBeats }],
  };
  const { locked, missing } = await laneOutcome(carrier, trackIndex, context);

  if (locked === true) {
    entry.envelopes = 0;
    appendDetail(entry, LANE_NOT_WRITTEN);
  } else if (missing != null) {
    // A stalled line can be in the scratch clip without being counted.
    entry.envelopes = Math.min(entry.envelopes, missing.written);
    appendDetail(entry, missing.note);
  }
}
