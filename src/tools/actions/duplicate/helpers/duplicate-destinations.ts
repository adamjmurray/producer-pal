// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import {
  barBeatToAbletonBeats,
  validateBarBeatPosition,
} from "#src/notation/barbeat/time/barbeat-time.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  type ArrangementTrack,
  warnUnusedTakeLane,
} from "#src/tools/shared/arrangement/helpers/take-lanes.ts";
import { warnIgnored } from "#src/shared/max/ignored-wording.ts";
import { refuseArrangementPositionPastCap } from "#src/tools/shared/validation/helpers/arrangement-position-cap.ts";
import { parseArrangementStartList } from "#src/tools/shared/validation/position-parsing.ts";
import {
  type ClipDestinations,
  type DuplicateArrangementTarget,
  warnInapplicableClipParams,
} from "./clip/clip-destinations.ts";
import { clipCopyBlocker } from "#src/tools/shared/clip/copy-clip-to-slot.ts";
import {
  ENVELOPE_CLIP_ONLY_TO_RETURN_SLOT,
  isReturnTrackClip,
} from "#src/tools/shared/clip/slot-contents/return-track-clips.ts";
import { validateDestinationParameter } from "./duplicate-input-validation.ts";
import { requireTrackIndex } from "#src/tools/shared/validation/object-path-for-api.ts";
import { songMeter } from "#src/tools/shared/validation/helpers/song-meter.ts";

/**
 * Resolves the comma-separated arrangementStart list to beats. Shared by clip
 * and scene duplication so both honor the schema's comma-separated promise
 * (scenes previously threw on a list). Any `loc:` entry was rewritten as
 * bar|beat at the tool boundary.
 * @param arrangementStart - Bar|beat position(s), comma-separated for multiple
 * @param timeSigNumerator - Time signature numerator
 * @param timeSigDenominator - Time signature denominator
 * @returns Array of positions in beats
 */
export function resolveArrangementPositions(
  arrangementStart: string | undefined,
  timeSigNumerator: number,
  timeSigDenominator: number,
): number[] {
  // A malformed list (e.g. "", "," or only whitespace) survives the earlier
  // trim-only checks but parses to zero positions. Callers cycle this list
  // against the destination tracks, so an empty one yields a copy at an
  // undefined position rather than no copies — throw instead.
  const positions = parseArrangementStartList(arrangementStart);

  if (positions.length === 0) {
    throw new Error("arrangementStart has no valid bar|beat positions");
  }

  return positions.map((pos) =>
    arrangementPositionToBeats(pos, timeSigNumerator, timeSigDenominator),
  );
}

/**
 * One bar|beat position in Ableton beats. Validated standalone first so a
 * 0-indexed/zero-bar arrangement start gets the 1-indexing steer, not a silent
 * pre-origin beat.
 * @param position - A bar|beat position
 * @param timeSigNumerator - Time signature numerator
 * @param timeSigDenominator - Time signature denominator
 * @returns The position in beats
 */
export function arrangementPositionToBeats(
  position: string,
  timeSigNumerator: number,
  timeSigDenominator: number,
): number {
  validateBarBeatPosition(position);

  return barBeatToAbletonBeats(position, timeSigNumerator, timeSigDenominator);
}

/**
 * Refuses a call that names an arrangement position Live won't take, before the
 * first copy or take lane exists. Live declines such a position without saying
 * why, and a take lane made for it is left behind empty.
 *
 * Only the positions the call writes out are checked: copies laid end to end
 * from one scene position are placed from lengths read as the scene is copied.
 * @param arrangementStart - Bar|beat position list, as settled for the call
 * @param startParam - The param the caller wrote that list in
 * @param clipDestinations - Each clip source's destinations, or null
 * @throws When a named position is past the last one Live allows
 */
export function refuseDuplicatePositionsPastCap(
  arrangementStart: string | undefined,
  startParam: string,
  clipDestinations: ClipDestinations[] | null,
): void {
  const named = [
    ...(hasArrangementPosition(arrangementStart)
      ? parseArrangementStartList(arrangementStart).map((position) => ({
          position,
          param: startParam,
        }))
      : []),
    ...(clipDestinations ?? []).flatMap(({ arrangementPositions }) =>
      arrangementPositions.flatMap((position) =>
        position == null ? [] : [{ position, param: "toPath" }],
      ),
    ),
  ];

  const { numerator, denominator } = songMeter();

  for (const { position, param } of named) {
    refuseArrangementPositionPastCap(
      arrangementPositionToBeats(position, numerator, denominator),
      numerator,
      denominator,
      param,
    );
  }
}

/**
 * Reports whether the call names an arrangement position.
 * @param arrangementStart - Bar|beat position(s)
 * @returns True when one is named
 */
export function hasArrangementPosition(
  arrangementStart: string | undefined,
): boolean {
  return arrangementStart != null && arrangementStart.trim() !== "";
}

/**
 * Infers the duplication destination for a track, scene, or device. Clips
 * resolve theirs from toPath (see clip-destinations.ts).
 * @param type - Type of object being duplicated
 * @param arrangementStart - Bar|beat position
 * @returns Inferred destination
 */
export function inferDestination(
  type: string,
  arrangementStart: string | undefined,
): "session" | "arrangement" | undefined {
  if (hasArrangementPosition(arrangementStart)) {
    return "arrangement";
  }

  if (type === "device" || type === "drum-pad") {
    return undefined;
  }

  // Tracks and scenes default to session (in-place duplication)
  return "session";
}

/** Where a clip's copies go, and why any named destination can't take one. */
export interface ResolvedDestinations {
  /** One entry per request: the destination, or null where it can't be used. */
  destinations: (ArrangementTrack | null)[];
  /** Why each unusable destination can't be used, aligned with the requests. */
  refusals: (string | null)[];
}

/**
 * Resolves the tracks a clip is duplicated onto in the arrangement, marking the
 * ones it can't be copied to. A destination is skipped rather than fatal, so one
 * bad entry in a comma-separated toPath doesn't cost the good ones.
 *
 * A skipped entry comes back as null rather than being removed, and one that
 * arrived null stays null. Name and color are counted per requested
 * destination, so a shorter list here would slide every name after the gap onto
 * the wrong copy.
 *
 * An entry with no track — a bare `[5|1]` — is the source clip's own, which is
 * also what an empty list means. Neither is checked for type or existence: the
 * clip is already on it.
 * @param sourceClip - The clip being duplicated
 * @param targets - Requested destinations, or empty for the source's own track
 * @returns One entry per request: the destination, or null where it can't be
 *   used, plus why each unusable one can't be — for that destination's own entry
 */
export function resolveDestinationTargets(
  sourceClip: LiveAPI,
  targets: (DuplicateArrangementTarget | null)[],
): ResolvedDestinations {
  // An envelope clip has no arrangement to go to: every entry is refused.
  if (isReturnTrackClip(sourceClip)) {
    const count = Math.max(targets.length, 1);

    return {
      destinations: Array.from({ length: count }, () => null),
      refusals: Array.from(
        { length: count },
        () => ENVELOPE_CLIP_ONLY_TO_RETURN_SLOT,
      ),
    };
  }

  const ownTrack = (): ArrangementTrack => {
    return { trackIndex: requireTrackIndex(sourceClip), takeLane: null };
  };

  if (targets.length === 0) {
    return { destinations: [ownTrack()], refusals: [null] };
  }

  const clipIsMidi = sourceClip.getProperty("is_midi_clip") === 1;
  const refusals: (string | null)[] = [];
  const destinations = targets.map((target) => {
    refusals.push(null);

    if (target == null) {
      return null;
    }

    if (target.trackIndex == null) {
      return { ...target, ...ownTrack() };
    }

    const blocker = copyBlockedToTrack(target.trackIndex, clipIsMidi);

    if (blocker == null) {
      return { ...target, trackIndex: target.trackIndex };
    }

    refusals[refusals.length - 1] = blocker;

    return null;
  });

  return { destinations, refusals };
}

/**
 * Why a clip can't be copied to a track, or null when it can.
 *
 * Live refuses a wrong-type or frozen destination without saying why. Asking
 * first names the reason on that destination's own entry; without it the copy
 * just fails downstream with a position and no cause.
 * @param trackIndex - Destination track index
 * @param clipIsMidi - Whether the clip being copied is MIDI
 * @returns The reason, or null when the copy can be made
 */
function copyBlockedToTrack(
  trackIndex: number,
  clipIsMidi: boolean,
): string | null {
  const track = LiveAPI.from(livePath.track(trackIndex));

  if (!track.exists()) {
    return `no track at toPath "t${trackIndex}"`;
  }

  return clipCopyBlocker(clipIsMidi, trackIndex, track);
}

interface DestinationParams {
  type: string;
  clipDestinations: ClipDestinations | null;
  toPath: string | undefined;
  arrangementStart: string | undefined;
  arrangementLength: string | undefined;
  sourceStart?: string;
  takeLane: number | string | undefined;
  takeLaneName: string | undefined;
  /** Whether this call copies clips lane to lane rather than making a track. */
  laneCopy: boolean;
  /** Whether a destination names a take lane, which the call may create. */
  toTakeLane: boolean;
  /** The param the caller wrote the positions in */
  startParam?: string;
}

/**
 * Settle where the copies go, warning for every param the chosen destination
 * has no use for (a param the type has no use for was refused up front).
 * @param params - The destination and position params as the tool received them
 * @returns The destination, or undefined when the type has none
 */
export function resolveDestinationAndWarn(
  params: DestinationParams,
): "session" | "arrangement" | undefined {
  const { type, clipDestinations, arrangementStart } = params;
  const { arrangementLength, takeLane, takeLaneName } = params;

  if (clipDestinations != null) {
    warnInapplicableClipParams(
      clipDestinations,
      arrangementLength,
      params.sourceStart,
    );
  }

  const destination =
    clipDestinations?.destination ?? inferDestination(type, arrangementStart);

  validateDestinationParameter(
    type,
    destination,
    params.laneCopy,
    params.startParam,
  );
  warnUnusedArrangementLength(type, destination, arrangementLength);

  // takeLane and takeLaneName only apply to arrangement-destination clips (and
  // takeLaneName to a track copied onto a lane); the helper warns for the
  // rest so a malformed value doesn't throw before the warn-and-ignore path.
  // Where they do apply, the destination resolver folded takeLane onto the
  // paths already, and the lane resolver warns if it had no new lane to name.
  warnUnusedTakeLane(
    type,
    destination,
    takeLane,
    takeLaneName,
    params.toTakeLane,
  );

  return destination;
}

/**
 * Whether any copy reads arrangementLength. Only clip and scene copies that
 * land on the arrangement do.
 * @param type - Type of object being duplicated
 * @param destination - Where the call's copies go
 * @returns True when some copy uses it
 */
export function readsArrangementLength(
  type: string,
  destination: string | undefined,
): boolean {
  return destination === "arrangement" && (type === "clip" || type === "scene");
}

/**
 * Warns once when a scene call sends an arrangementLength no copy reads. A type
 * that never reads it was refused up front.
 * @param type - Type of object being duplicated
 * @param destination - Where the call's copies go
 * @param arrangementLength - Requested arrangement length
 */
function warnUnusedArrangementLength(
  type: string,
  destination: string | undefined,
  arrangementLength: string | undefined,
): void {
  if (
    arrangementLength == null ||
    type !== "scene" ||
    readsArrangementLength(type, destination)
  ) {
    return;
  }

  warnIgnored(
    "arrangementLength",
    `only clip and scene copies to the arrangement use it (type "${type}")`,
  );
}
