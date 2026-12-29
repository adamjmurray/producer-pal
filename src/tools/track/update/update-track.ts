// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { appendDetail } from "#src/tools/shared/helpers/entry-details.ts";
import { refreshPath } from "#src/tools/shared/validation/object-path-for-api.ts";
import { trackIdAtPath } from "#src/tools/shared/validation/path-target-lookup.ts";
import { idIsGone } from "#src/tools/shared/write-pipeline/object-is-gone.ts";
import { whereObjectIs } from "#src/tools/shared/write-pipeline/where-object-is.ts";
import { blankTargetIgnores } from "#src/tools/shared/validation/lists/target-lists.ts";
import { runWrite } from "#src/tools/shared/write-pipeline/write-pipeline.ts";
import {
  type AnyEntry,
  type Call,
  type Done,
  type MaybePromise,
  type Outcome,
  type PipelineResult,
  type WriteSpec,
} from "#src/tools/shared/write-pipeline/write-pipeline-types.ts";
import {
  type TrackChecked,
  checkTrackCall,
} from "./helpers/call/check-track-call.ts";
import {
  type TrackCall,
  type UpdateTrackArgs,
  parseTrackCall,
  trackListArgs,
} from "./helpers/call/parse-track-call.ts";
import {
  type TrackPayload,
  trackTargets,
} from "./helpers/call/resolve-track-targets.ts";
import {
  type TrackEntry,
  type UpdateTrackResult,
  writeTrack,
} from "./helpers/call/write-track.ts";
import { lostDependentsDetails } from "./helpers/convert/dependent-routings.ts";
import { type RoutingParams } from "./helpers/track-routing-updates.ts";

/** What update-track answers: the lone entry, or one entry per target. */
export type UpdateTrackAnswer = PipelineResult<TrackEntry>;

/**
 * Updates properties of existing tracks, and the take lanes on them. Without
 * `convert` nothing awaits, so the answer is never a promise.
 * @param args - The track parameters
 * @param context - Internal context object
 * @returns Single entry, or array when more than one target was named
 */
export function updateTrack(
  args: UpdateTrackArgs & { convert?: undefined },
  context?: Partial<ToolContext>,
): UpdateTrackAnswer;
/**
 * Updates tracks, converting each through the remote script.
 * @param args - The track parameters
 * @param context - Internal context object, for the request deadline
 * @returns Single entry, or array when more than one target was named
 */
export function updateTrack(
  args: UpdateTrackArgs,
  context?: Partial<ToolContext>,
): MaybePromise<UpdateTrackAnswer>;

/**
 * Updates properties of existing tracks, and the take lanes on them
 * @param args - The track parameters
 * @param args.id - Track ID or comma-separated list of track IDs to update
 * @param args.ids - Hidden alias for id
 * @param args.path - Track or take lane path(s) to update instead of ids, comma-separated
 * @param args.paths - Hidden alias for path
 * @param args.name - Optional track name
 * @param args.color - Optional track color (CSS format: hex)
 * @param args.gainDb - Optional track gain in dB (-70 to 6)
 * @param args.pan - Optional pan position in stereo mode (-1 to 1)
 * @param args.panningMode - Optional panning mode ('stereo' or 'split')
 * @param args.leftPan - Optional left channel pan in split mode (-1 to 1)
 * @param args.rightPan - Optional right channel pan in split mode (-1 to 1)
 * @param args.mute - Optional mute state
 * @param args.solo - Optional solo state
 * @param args.arm - Optional arm state
 * @param args.inputRoutingType - Optional input routing type name or identifier
 * @param args.inputRoutingChannel - Optional input routing channel name or identifier
 * @param args.outputRoutingType - Optional output routing type name or identifier
 * @param args.outputRoutingChannel - Optional output routing channel name or identifier
 * @param args.inputRoutingTypeId - Deprecated alias for inputRoutingType
 * @param args.inputRoutingChannelId - Deprecated alias for inputRoutingChannel
 * @param args.outputRoutingTypeId - Deprecated alias for outputRoutingType
 * @param args.outputRoutingChannelId - Deprecated alias for outputRoutingChannel
 * @param args.monitoringState - Optional monitoring state ('in', 'auto', 'off')
 * @param args.sendGainDb - Deprecated, use sends; requires sendReturn
 * @param args.sendReturn - Deprecated, use sends; requires sendGainDb
 * @param args.sends - Optional [{return, gainDb}] list
 * @param context - Internal context object, for the request deadline
 * @returns The target when one was named, otherwise one entry per target
 */
export function updateTrack(
  args: UpdateTrackArgs,
  context: Partial<ToolContext> = {},
): MaybePromise<UpdateTrackAnswer> {
  return runWrite(
    TRACK_WRITE,
    args,
    context,
  ) as MaybePromise<UpdateTrackAnswer>;
}

const TRACK_WRITE: WriteSpec<
  UpdateTrackArgs,
  TrackCall,
  TrackPayload,
  TrackChecked,
  TrackEntry
> = {
  tool: "ppal-update-track",
  words: { rerun: "track" },
  parse: (args) => parseTrackCall(args),
  lists: trackListArgs,
  targets: trackTargets,
  check: (call, targets, { ctx }) => checkTrackCall(call, targets, ctx),
  write: writeTrack,
  settle: settleTrackUpdate,
  // A conversion adds a track, which shifts the paths after it.
  locate: {
    idAt: (path) => trackIdAtPath(path).id,
    whereIs: (id) => whereObjectIs(id),
  },
};

// --- Helpers below main export ---

/**
 * Once every target has had its turn: name each track by where it sits now, and
 * say what the call dropped and what other tracks lost.
 * @param done - What the call did
 * @param call - The call's shared state
 * @returns A promise only when there are other tracks to look at
 */
function settleTrackUpdate(
  done: Done<TrackPayload, TrackChecked, TrackEntry>,
  call: Call,
): MaybePromise<void> {
  const { sent, named, args, replaced } = done.checked;

  // A conversion adds a track after its source, so every path written before it
  // can be stale by now. Ids don't shift: read the paths again.
  if (args.convert != null) {
    refreshPaths(done.entries, done.outcomes);
  }

  // Said once the writes are done: it claims what the call did.
  for (const { param, why } of blankTargetIgnores(sent, "tracks", named)) {
    call.ignored(param, why);
  }

  return replaced.some(({ dependents }) => dependents?.length !== 0)
    ? sayLostRoutings(done)
    : undefined;
}

/**
 * Add to each removed track's entry the routings other tracks lost with it.
 * @param done - What the call did
 */
async function sayLostRoutings(
  done: Done<TrackPayload, TrackChecked, TrackEntry>,
): Promise<void> {
  const { targets, checked, entries, outcomes } = done;
  const details = await lostDependentsDetails(
    checked.replaced,
    (track, param, after) =>
      targets.some(
        ({ data }, index) =>
          index > after &&
          outcomes[index] === "written" &&
          data?.kind === "track" &&
          data.track.id === track &&
          checked.routingAt(index)[param as keyof RoutingParams] != null,
      ),
  );

  for (const [index, detail] of details) {
    appendDetail(entries[index] as TrackEntry, detail);
  }
}

/**
 * Read again the path of each entry written, and of the track it converted to.
 * An entry whose object is gone drops its path: the old one names another
 * track now.
 * @param entries - One entry per target
 * @param outcomes - What happened to each target
 */
function refreshPaths(
  entries: Array<AnyEntry<TrackEntry>>,
  outcomes: Outcome[],
): void {
  for (const [index, entry] of entries.entries()) {
    const written = entry as Partial<UpdateTrackResult>;

    if (outcomes[index] !== "written" || written.id == null) {
      continue;
    }

    const { converted } = written;

    if (converted?.sourceRemoved === true || idIsGone(written.id)) {
      delete written.path;
    } else {
      refreshPath(written, written.id);
    }

    if (converted != null) {
      refreshPath(converted.track, converted.track.id);
    }
  }
}
