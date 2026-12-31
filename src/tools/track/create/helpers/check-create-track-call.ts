// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { livePath } from "#src/shared/live-api-path-builders.ts";
import { MAX_AUTO_CREATED_TRACKS } from "#src/tools/constants.ts";
import {
  type InsertionRun,
  startInsertionRun,
} from "#src/tools/shared/validation/lists/insertion-run.ts";
import {
  type PairedLabels,
  pairLabels,
} from "#src/tools/shared/validation/lists/labeled-targets.ts";
import { type Target } from "#src/tools/shared/write-pipeline/write-pipeline-types.ts";
import { type CreateTrackTarget } from "./create-track-targets.ts";
import { refuseTrackCount } from "./track-cap.ts";
import { type CreateTrackCall } from "./parse-create-track-call.ts";

/** What the check found, shared by every target's write. */
export interface CreateTrackChecked extends PairedLabels {
  liveSet: LiveAPI;
  call: CreateTrackCall;
  /** The regular tracks' inserts; null when the call makes only return tracks */
  run: InsertionRun | null;
  /** Each target's place in `run`, by target; undefined for a return track */
  entryOf: Array<number | undefined>;
  /** How many return tracks the Set had before the call */
  returnBase: number;
  /** How many return tracks the call has made so far */
  returnsMade: number;
}

/**
 * Stage 3: refuse a call past the track cap, plan where the regular tracks go,
 * and pair names and colors with the tracks. Reads only.
 * @param call - The create-track call
 * @param targets - The call's targets
 * @returns What every write shares
 * @throws Error when the call makes more tracks than the cap allows, or a name
 *   or color list can't be paired
 */
export function checkCreateTrackCall(
  call: CreateTrackCall,
  targets: Array<Target<CreateTrackTarget>>,
): CreateTrackChecked {
  // The cap is on what one call makes, not on where: a Set can already hold
  // more tracks than this, and inserting among them is fine.
  if (targets.length > MAX_AUTO_CREATED_TRACKS) {
    refuseTrackCount(targets.length);
  }

  const liveSet = LiveAPI.from(livePath.liveSet);
  const entryOf: Array<number | undefined> = [];
  const spots: CreateTrackTarget["spot"][] = [];

  for (const [index, { data }] of targets.entries()) {
    const { type, spot } = data as CreateTrackTarget;

    // Return tracks aren't in the plan: Live puts them on the end of their own
    // list.
    if (type !== "return") {
      entryOf[index] = spots.length;
      spots.push(spot);
    }
  }

  const run =
    spots.length === 0
      ? null
      : startInsertionRun(spots, liveSet.getChildIds("tracks"));

  return {
    ...pairLabels({
      noun: "track",
      count: targets.length,
      name: call.name,
      color: call.color,
    }),
    liveSet,
    call,
    run,
    entryOf,
    // Read only when the call makes one: return tracks append, so this is where
    // the first lands.
    returnBase:
      spots.length === targets.length
        ? 0
        : liveSet.getChildIds("return_tracks").length,
    returnsMade: 0,
  };
}
