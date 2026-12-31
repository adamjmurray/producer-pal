// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { liveVersionAtLeast } from "#src/tools/shared/helpers/live-api-values.ts";
import { type ResolvedEnvelopeLine } from "../targets/envelope-targets.ts";
import { type ClipAddress } from "../write-envelope-lines.ts";

/** Why points aren't written to an unwarped audio clip. */
const UNWARPED_CLIP_REFUSAL =
  "not written: an unwarped audio clip can't play envelopes. Set warping: true on the clip, then write it again";

/** The oldest Live whose Python API can write envelope points. */
const WRITE_POINTS_MIN_VERSION = "12.4";

/** Why points aren't written on an older Live. */
const OLD_LIVE_REFUSAL = `not written: writing envelope points requires Live ${WRITE_POINTS_MIN_VERSION} or later. An empty line still clears an envelope`;

/** Why an empty line does nothing to an arrangement clip. */
const LANE_CLEAR_REFUSAL =
  "not cleared: an arrangement lane can't be cleared; write a flat line instead";

/**
 * Why a line can't be written on this clip, before anything is touched.
 * @param resolved - The line, with the parameter it reaches
 * @param address - The clip it writes to
 * @returns The reason, or undefined when it can be written
 */
export function lineRefusal(
  resolved: Exclude<ResolvedEnvelopeLine, { error: string }>,
  address: ClipAddress,
): string | undefined {
  if (resolved.line.notation === "") {
    return address.carrier === true ? LANE_CLEAR_REFUSAL : undefined;
  }

  // Only the track's own mixer has no device.
  if (
    address.mixerRefusal != null &&
    "target" in resolved &&
    resolved.target.device == null
  ) {
    return address.mixerRefusal;
  }

  // A clear still runs on an unwarped clip: removing an envelope that can't
  // play does no harm.
  if (address.unwarped) {
    return UNWARPED_CLIP_REFUSAL;
  }

  return address.canWritePoints ? undefined : OLD_LIVE_REFUSAL;
}

/**
 * Whether this Live can write envelope points.
 * @returns True on 12.4 or later
 */
export function canWriteEnvelopePoints(): boolean {
  return liveVersionAtLeast(WRITE_POINTS_MIN_VERSION);
}
