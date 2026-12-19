// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { abletonBeatsToDuration } from "#src/notation/barbeat/time/barbeat-time.ts";
import {
  createAudioClipInSession,
  removeSessionClip,
} from "#src/tools/shared/arrangement/helpers/scratch-clips.ts";
import { songMeter } from "#src/tools/shared/validation/helpers/song-meter.ts";
import {
  markClipLanded,
  noteClipReason,
  refuseClipWork,
  type ClipReasons,
} from "#src/tools/clip/update/helpers/entries/clip-reasons.ts";
import { type ClipIdResult } from "./arrangement-length-changes.ts";
import {
  audioClipSampleSeconds,
  unwarpedBeatsPerSecond,
} from "#src/tools/clip/helpers/audio-clip-timing.ts";
import { setUnwarpedLoopEnd } from "#src/tools/shared/arrangement/arrangement-clip-resize.ts";
import { warpedFileEndBeats } from "#src/tools/clip/helpers/warped-file-end.ts";
import { SAME_TIME_EPSILON } from "#src/shared/config.ts";

/** Why a clip that should have grown stopped short, with nothing in its way. */
export const LIVE_STOPPED_IT = "Live stopped the clip there";

/** An unlooped audio clip can only show what its file holds. */
const NO_MORE_CONTENT = "the audio file has no more content to show";

interface HandleUnloopedLengtheningArgs {
  clip: LiveAPI;
  isAudioClip: boolean;
  arrangementLengthBeats: number;
  currentArrangementLength: number;
  currentEndTime: number;
  track: LiveAPI;
  /** Empties the lane up to where the clip will end, so it can grow there. */
  clearAhead: (targetEnd: number) => void;
  /** What each clip has to say beyond its result. */
  reasons: ClipReasons;
}

/**
 * Handle unlooped clip lengthening
 * @param options - Parameters object
 * @param options.clip - The LiveAPI clip object
 * @param options.isAudioClip - Whether the clip is an audio clip
 * @param options.arrangementLengthBeats - Target length in beats
 * @param options.currentArrangementLength - Current length in beats
 * @param options.currentEndTime - Current end time in beats
 * @param options.track - The LiveAPI track object
 * @param options.clearAhead - Empties the lane up to a target end, in beats
 * @param options.reasons - What each clip has to say beyond its result
 * @returns The clip when it was resized, or empty when it couldn't grow
 */
export function handleUnloopedLengthening({
  clip,
  isAudioClip,
  arrangementLengthBeats,
  currentArrangementLength,
  currentEndTime,
  track,
  clearAhead,
  reasons,
}: HandleUnloopedLengtheningArgs): ClipIdResult[] {
  const clipStartMarker = clip.getProperty("start_marker") as number;
  const clipStartTime = currentEndTime - currentArrangementLength;
  // Live stops a growing clip at the next one, so clear up to where it'll end.
  const clearTo = (spanBeats: number): void =>
    clearAhead(clipStartTime + spanBeats);

  // MIDI clip handling — set loop_end to extend arrangement length directly
  if (!isAudioClip) {
    clearTo(arrangementLengthBeats);

    const currentEndMarker = clip.getProperty("end_marker") as number;
    const targetEndMarker = clipStartMarker + arrangementLengthBeats;

    // Extend end_marker so notes are visible in the extended region
    if (targetEndMarker > currentEndMarker) {
      clip.set("end_marker", targetEndMarker);
    }

    // Set loop_end to extend arrangement length
    const loopStart = clip.getProperty("loop_start") as number;

    clip.set("loop_end", loopStart + arrangementLengthBeats);

    const landed = (clip.getProperty("end_time") as number) - clipStartTime;

    // A clip that didn't grow isn't reported as resized, as with audio.
    return checkClearedGrowth(
      reasons,
      clip.id,
      landed,
      currentArrangementLength,
      arrangementLengthBeats,
    )
      ? [{ id: clip.id }]
      : [];
  }

  // Audio: the clip can only grow as far as its file reaches.
  const isWarped = (clip.getProperty("warping") as number) === 1;
  const clipEndMarkerBeats = clip.getProperty("end_marker") as number;
  const contentLength = clipEndMarkerBeats - clipStartMarker;

  // Zero-content clips have nothing to show
  if (contentLength <= SAME_TIME_EPSILON) {
    refuseClipWork(
      reasons,
      clip.id,
      "arrangementLength unchanged: the clip shows no audio to lengthen",
    );

    return [];
  }

  const grew = isWarped
    ? lengthenWarpedUnloopedAudio(
        clip,
        track,
        arrangementLengthBeats,
        currentArrangementLength,
        clipStartMarker,
        clearTo,
        reasons,
      )
    : lengthenUnwarpedAudio(
        clip,
        arrangementLengthBeats,
        currentArrangementLength,
        clipStartTime,
        clearTo,
        reasons,
      );

  // A clip that didn't grow isn't reported as resized, so the refusal stands.
  return grew ? [{ id: clip.id }] : [];
}

// --- Helpers below main exports ---

/**
 * Lengthen a warped unlooped audio clip by setting loop_end (in content beats).
 * Live doesn't stop a warped clip's loop_end at the end of the file, so the
 * file end is worked out here and the target capped to it.
 * @param clip - The warped audio clip
 * @param track - Track containing the clip
 * @param arrangementLengthBeats - Target arrangement length in beats
 * @param currentArrangementLength - Current arrangement length in beats
 * @param clipStartMarker - Clip's start_marker position
 * @param clearTo - Empties the lane up to a span from the clip's start
 * @param reasons - What each clip has to say beyond its result
 * @returns Whether the clip grew
 */
function lengthenWarpedUnloopedAudio(
  clip: LiveAPI,
  track: LiveAPI,
  arrangementLengthBeats: number,
  currentArrangementLength: number,
  clipStartMarker: number,
  clearTo: (spanBeats: number) => void,
  reasons: ClipReasons,
): boolean {
  const fileContentBoundary =
    warpedFileEndBeats(clip) ?? scratchClipFileEnd(clip, track, reasons);

  const totalContentFromStart = fileContentBoundary - clipStartMarker;

  // No additional content beyond what's already shown — skip entirely
  if (totalContentFromStart <= currentArrangementLength + SAME_TIME_EPSILON) {
    noteNothingToShow(reasons, clip.id);

    return false;
  }

  // Cap effective target to available file content
  const effectiveTarget = Math.min(
    arrangementLengthBeats,
    totalContentFromStart,
  );

  if (effectiveTarget < arrangementLengthBeats - SAME_TIME_EPSILON) {
    noteLandedShort(reasons, clip.id, effectiveTarget, NO_MORE_CONTENT);
  }

  clearTo(effectiveTarget);

  // For warped clips: loop_end is in content beats, 1:1 with arrangement beats
  const loopStart = clip.getProperty("loop_start") as number;
  const targetLoopEnd = loopStart + effectiveTarget;

  clip.set("loop_end", targetLoopEnd);

  // Also extend end_marker to match (end_marker isn't auto-extended on warped clips)
  const targetEndMarker = clipStartMarker + effectiveTarget;
  const currentEndMarker = clip.getProperty("end_marker") as number;

  if (targetEndMarker > currentEndMarker) {
    clip.set("end_marker", targetEndMarker);
  }

  return true;
}

/**
 * Where the file ends on a fresh clip of it, for a clip whose own warp markers
 * can't be read. Right only while the clip still has the file's saved warp.
 * @param clip - The warped audio clip
 * @param track - Track containing the clip
 * @param reasons - What each clip has to say beyond its result
 * @returns The beat the file ends on
 */
function scratchClipFileEnd(
  clip: LiveAPI,
  track: LiveAPI,
  reasons: ClipReasons,
): number {
  const filePath = clip.getProperty("file_path") as string;
  const reportScratch = (message: string): void =>
    noteClipReason(reasons, clip.id, message);
  // loop_end 1 keeps the scratch clip's end_marker at the file's own length.
  const session = createAudioClipInSession(track, 1, filePath, reportScratch);

  // Removed even if the read throws: the scratch clip would otherwise stay,
  // and its scene with it.
  try {
    return session.clip.getProperty("end_marker") as number;
  } finally {
    removeSessionClip(session, reportScratch);
  }
}

/**
 * Lengthen an unwarped audio clip by setting loop_end (in seconds).
 * Ableton auto-clamps to the file boundary if the target exceeds the sample length.
 * @param clip - The unwarped audio clip
 * @param arrangementLengthBeats - Target arrangement length in beats
 * @param currentArrangementLength - Current arrangement length in beats
 * @param clipStartTime - Where the clip starts, in beats
 * @param clearTo - Empties the lane up to a span from the clip's start
 * @param reasons - What each clip has to say beyond its result
 * @returns Whether the clip grew
 */
function lengthenUnwarpedAudio(
  clip: LiveAPI,
  arrangementLengthBeats: number,
  currentArrangementLength: number,
  clipStartTime: number,
  clearTo: (spanBeats: number) => void,
  reasons: ClipReasons,
): boolean {
  const loopStart = clip.getProperty("loop_start") as number;
  // The Set's tempo, not the clip's span ÷ its markers: a clip that spans less
  // than its sample would read as a slower rate and overshoot.
  const rate = unwarpedBeatsPerSecond(clip);
  const targetLoopEnd = loopStart + arrangementLengthBeats / rate;
  // Clear only as far as the file lets it grow, when its length is known.
  const sampleSeconds = audioClipSampleSeconds(clip);
  const reachBeats =
    sampleSeconds > 0
      ? (sampleSeconds - loopStart) * rate
      : arrangementLengthBeats;

  clearTo(Math.min(arrangementLengthBeats, reachBeats));
  setUnwarpedLoopEnd(clip, targetLoopEnd, arrangementLengthBeats);

  // Read back the span to check what Live allowed
  const actualArrangementLength =
    (clip.getProperty("end_time") as number) - clipStartTime;

  // The file reaches the target when its length is known and long enough, so
  // then it wasn't the file that stopped the clip.
  const fileReachesTarget =
    sampleSeconds > 0 &&
    reachBeats >= arrangementLengthBeats - SAME_TIME_EPSILON;

  if (actualArrangementLength <= currentArrangementLength + SAME_TIME_EPSILON) {
    if (fileReachesTarget) {
      refuseClipWork(
        reasons,
        clip.id,
        `arrangementLength unchanged: ${LIVE_STOPPED_IT}`,
      );
    } else {
      noteNothingToShow(reasons, clip.id);
    }

    return false;
  }

  // The region ends where the clip does, so a read of it agrees with the span.
  clip.set(
    "end_marker",
    (clip.getProperty("start_marker") as number) +
      actualArrangementLength / rate,
  );

  if (landedOffTarget(actualArrangementLength, arrangementLengthBeats)) {
    // Past the target, or short of it for a reason other than the file.
    noteLandedShort(
      reasons,
      clip.id,
      actualArrangementLength,
      !fileReachesTarget && actualArrangementLength < arrangementLengthBeats
        ? NO_MORE_CONTENT
        : LIVE_STOPPED_IT,
    );
  }

  return true;
}

/**
 * Note that the file ran out before the clip could grow at all, so
 * arrangementLength did nothing.
 * @param reasons - What each clip has to say, added to
 * @param clipId - The clip that couldn't grow
 */
function noteNothingToShow(reasons: ClipReasons, clipId: string): void {
  refuseClipWork(
    reasons,
    clipId,
    `arrangementLength unchanged: ${NO_MORE_CONTENT}`,
  );
}

/**
 * Check a clip that grew with its lane cleared ahead. Nothing else could stop
 * it, so a clip that stayed put or landed off the target is Live's doing.
 * @param reasons - What each clip has to say, added to
 * @param clipId - The clip that was lengthened
 * @param landedBeats - The arrangement length it reached, in beats
 * @param currentBeats - The arrangement length it had before, in beats
 * @param targetBeats - The arrangement length asked for, in beats
 * @returns Whether the clip grew
 */
export function checkClearedGrowth(
  reasons: ClipReasons,
  clipId: string,
  landedBeats: number,
  currentBeats: number,
  targetBeats: number,
): boolean {
  if (landedBeats <= currentBeats + SAME_TIME_EPSILON) {
    refuseClipWork(
      reasons,
      clipId,
      `arrangementLength unchanged: ${LIVE_STOPPED_IT}`,
    );

    return false;
  }

  if (landedOffTarget(landedBeats, targetBeats)) {
    noteLandedShort(reasons, clipId, landedBeats, LIVE_STOPPED_IT);
  }

  return true;
}

/**
 * @param landedBeats - The length a clip reached, in beats
 * @param targetBeats - The length asked for, in beats
 * @returns Whether it is off the target by more than the rounding a read-back
 *   allows, in either direction
 */
export function landedOffTarget(
  landedBeats: number,
  targetBeats: number,
): boolean {
  return (
    landedBeats < targetBeats - SAME_TIME_EPSILON ||
    landedBeats > targetBeats + SAME_TIME_EPSILON
  );
}

/**
 * Note that the clip landed at a length other than the one asked for.
 * @param reasons - What each clip has to say, added to
 * @param clipId - The clip that grew
 * @param landedBeats - The arrangement length it reached, in beats
 * @param why - Why it stopped there
 */
export function noteLandedShort(
  reasons: ClipReasons,
  clipId: string,
  landedBeats: number,
  why: string,
): void {
  const { numerator, denominator } = songMeter();

  markClipLanded(reasons, clipId);
  noteClipReason(
    reasons,
    clipId,
    `arrangementLength landed at ${abletonBeatsToDuration(landedBeats, numerator, denominator)}: ${why}`,
  );
}
