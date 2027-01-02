// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Selecting a spot on the arrangement timeline: `t0[5|1]`, or `t0/l0[5|1]` on a
// take lane. The spot itself is the Live Set's arrangement start marker, and a
// clip covering it is selected the way any other clip is.

import { abletonBeatsToBarBeat } from "#src/notation/barbeat/time/barbeat-time.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { arrangementPositionTarget } from "#src/tools/shared/arrangement/helpers/arrangement-clip-at-position.ts";
import { type CompleteArrangementPosition } from "#src/tools/shared/validation/helpers/object-path-position.ts";
import { songMeter } from "#src/tools/shared/validation/helpers/song-meter.ts";
import { isPastSongEnd, moveStartMarker } from "./start-marker.ts";

/** What a position path names, before any of it is written. */
export interface ArrangementPositionTargets {
  /** Where the start marker goes, in Ableton beats. */
  beats: number;
  /** The same spot, as the path spelled it. */
  position: string;
  /** The clip covering the spot, if one does. */
  clipId?: string;
  /** Says the track doesn't have the lane, when it doesn't. */
  missingTakeLane?: string;
}

/**
 * Read a position path. Nothing is written here: a position Live can't resolve
 * has to fail before select touches anything, like every other target.
 * @param position - The spot the path named, or undefined for other paths
 * @returns The spot and the clip on it, or undefined when there was no position
 */
export function resolveArrangementPosition(
  position: CompleteArrangementPosition | undefined,
): ArrangementPositionTargets | undefined {
  if (position == null) {
    return undefined;
  }

  const { beats, clip } = arrangementPositionTarget(position, "path");

  return {
    beats,
    position: position.position,
    clipId: clip?.id,
    missingTakeLane: missingTakeLaneReason(position),
  };
}

/**
 * Move the arrangement start marker, where the next play begins. Not
 * `current_song_time`: that jumps playback itself, which navigating shouldn't.
 * Call it once the track is selected: what it says about a missing lane claims
 * that too.
 * @param targets - What the path named
 * @returns What the call couldn't reach, or undefined when it reached it all
 */
export function applyArrangementStart(
  targets: ArrangementPositionTargets,
): string | undefined {
  const { beats, position, missingTakeLane } = targets;
  const notMoved = moveStartOrSayWhy(beats);

  if (missingTakeLane == null) {
    return notMoved;
  }

  const did =
    notMoved == null
      ? `selected the track and moved the start marker to ${position}`
      : `selected the track, but ${notMoved}`;

  return `${missingTakeLane}; ${did}`;
}

// --- Helpers below main exports ---

/**
 * Move the start marker, and check it went.
 * @param beats - The spot, in Ableton beats
 * @returns Where the marker is instead, or undefined when it moved
 */
function moveStartOrSayWhy(beats: number): string | undefined {
  const liveSet = LiveAPI.from(livePath.liveSet);

  if (moveStartMarker(liveSet, beats)) {
    return undefined;
  }

  const { numerator, denominator } = songMeter();
  const [asked, now] = [beats, liveSet.getProperty("start_time") as number].map(
    (at) => abletonBeatsToBarBeat(at, numerator, denominator),
  );
  const why = isPastSongEnd(liveSet, beats) ? ", past the end of the song" : "";

  return `the start marker did not move to ${asked}${why}; it is at ${now}`;
}

/**
 * Why a lane that isn't there is worth saying something about. The spot on the
 * timeline is the point of the call and a missing lane never holds a clip, so
 * the call still does its part — but a caller expecting the take it named
 * would otherwise read the empty result as "nothing recorded there".
 * @param position - The spot the path named
 * @returns The reason, or undefined when the lane is there or wasn't named
 */
function missingTakeLaneReason(
  position: CompleteArrangementPosition,
): string | undefined {
  const { lane } = position;

  if (lane.kind !== "take-lane") {
    return undefined;
  }

  const lanePath = livePath.track(lane.trackIndex).takeLane(lane.laneIndex);

  if (LiveAPI.from(lanePath).exists()) {
    return undefined;
  }

  return `take lane "l${lane.laneIndex}" does not exist on track "t${lane.trackIndex}"`;
}
