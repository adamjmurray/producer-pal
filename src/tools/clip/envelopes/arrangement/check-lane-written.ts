// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Checking that a session clip's copy reached the lane. With Options > Lock
// Envelopes on, Live copies the clip to the arrangement but none of its
// automation, and reports nothing. The Live API can't read that setting, so
// the lane is looked at instead: a parameter whose lane was just written reads
// as automated at once.

import { livePath } from "#src/shared/live-api-path-builders.ts";
import { mixerParameter } from "#src/tools/clip/read/helpers/clip-envelopes.ts";
import { type ClipResult } from "#src/tools/clip/helpers/clip-results.ts";
import { followsArrangement } from "#src/tools/shared/arrangement/tracks/follows-arrangement.ts";
import { appendDetail } from "#src/tools/shared/helpers/entry-details.ts";
import { manageOffered } from "#src/tools/shared/remote-script/remote-script-setup.ts";
import {
  READ_DETAIL_MAX_WAIT_MS,
  WRITE_AFTER_READ_RESERVE_MS,
} from "#src/tools/shared/remote-script/remote-script-wait.ts";
import { envelopeRoute } from "../envelope-route.ts";
import { trackText } from "../envelope-track.ts";
import {
  ENVELOPE_ROUTES,
  type EnvelopeListResult,
} from "../remote-script-envelope-contract.ts";

/** `automation_state` of a parameter with no lane. */
const NO_LANE = 0;

/** Why a lane took nothing, and what to do about it. */
export const LOCK_ENVELOPES_CAUSE =
  "Live copied no automation, as it does while Options > Lock Envelopes is on; have the user turn it off, then re-run";

/** What an `envelopes` write says when the stamp wrote nothing. */
export const LANE_NOT_WRITTEN = `not written to the lane: ${LOCK_ENVELOPES_CAUSE}`;

type CheckContext = Partial<
  Pick<ToolContext, "deadline" | "manageAvailable" | "smallModelMode">
>;

/**
 * After an `envelopes` stamp, say so on the entry when the lane took nothing.
 * @param entry - The clip's result entry, written to
 * @param stamped - The track, and the scratch clip that was stamped
 * @param stamped.trackIndex - The track
 * @param stamped.carrierId - The scratch session clip, still in its slot
 * @param context - The call's deadline and who the caller is
 */
export async function checkLaneWritten(
  entry: ClipResult,
  stamped: { trackIndex: number; carrierId: string },
  context: CheckContext,
): Promise<void> {
  if (typeof entry.envelopes !== "number" || entry.envelopes === 0) {
    return;
  }

  const { trackIndex, carrierId } = stamped;
  // The scratch clip holds exactly the envelopes that were stamped.
  const carrier = {
    trackIndex,
    slot: LiveAPI.from(carrierId).clipSlotIndex as number,
  };

  if (await laneTookNothing(carrier, trackIndex, context)) {
    entry.envelopes = 0;
    appendDetail(entry, LANE_NOT_WRITTEN);
  }
}

/**
 * Whether a session clip's copy to the arrangement left a lane unwritten: one
 * of the parameters it automates has no lane on the track it was copied to.
 *
 * False when it can't tell: the remote script didn't answer, or the track
 * plays from Session, where every parameter reads as not automated. A
 * parameter that already had a lane reads the same either way, so that case
 * isn't caught. Never throws.
 * @param clip - The session clip that was copied, still in its slot
 * @param clip.trackIndex - Its track
 * @param clip.slot - Its scene index
 * @param toTrackIndex - The track it was copied to
 * @param context - The call's deadline and who the caller is
 * @returns True when a lane the copy should have written isn't there
 */
export async function laneTookNothing(
  clip: { trackIndex: number; slot: number },
  toTrackIndex: number,
  context: CheckContext,
): Promise<boolean> {
  try {
    const to = LiveAPI.from(livePath.track(toTrackIndex));

    if (!followsArrangement(to)) {
      return false;
    }

    const listed = await envelopeRoute<EnvelopeListResult>(
      ENVELOPE_ROUTES.list,
      {
        track: trackText({ kind: "regular", index: clip.trackIndex }),
        slot: clip.slot,
      },
      context.deadline,
      manageOffered(context),
      READ_DETAIL_MAX_WAIT_MS,
      WRITE_AFTER_READ_RESERVE_MS,
    );

    if (!listed.ok) {
      return false;
    }

    const { envelopes } = listed.result;

    if (clip.trackIndex === toTrackIndex) {
      return envelopes.some(
        ({ parameter }) => parameter.automation_state === NO_LANE,
      );
    }

    // Only the mixer envelopes copy to another track, onto its own mixer.
    return envelopes.some(
      (entry) =>
        entry.device == null &&
        mixerParameter(to, entry.parameter_name)?.getProperty(
          "automation_state",
        ) === NO_LANE,
    );
  } catch {
    return false;
  }
}
