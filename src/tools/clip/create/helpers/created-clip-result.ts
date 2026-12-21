// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { songMeter } from "#src/tools/shared/validation/helpers/song-meter.ts";
import {
  abletonBeatsToBarBeat,
  abletonBeatsToDuration,
} from "#src/notation/barbeat/time/barbeat-time.ts";
import { type TransformCounts } from "#src/notation/transform/transformed-count.ts";
import { SAME_TIME_EPSILON } from "#src/shared/config.ts";
import { audioClipTiming } from "#src/tools/clip/helpers/audio-clip-timing.ts";
import { arrangementSpanOf } from "#src/tools/shared/arrangement/arrangement-clip-resize.ts";
import { getClipNoteCount } from "#src/tools/shared/clip/clip-notes.ts";
import { clipRegionWrites } from "#src/tools/shared/clip/clip-region-writes.ts";
import { slotPath } from "#src/tools/shared/validation/helpers/object-paths.ts";
import {
  landedColor,
  type LandedColor,
} from "#src/tools/shared/helpers/landed-color.ts";
import { objectPathForApi } from "#src/tools/shared/validation/object-path-for-api.ts";

export interface ClipPropertiesToSet {
  [key: string]: unknown; // Required for setAll() compatibility with Record<string, unknown>
  start_marker: number;
  loop_start: number;
  loop_end: number;
  end_marker: number;
  name?: string;
  color?: string;
  looping?: number;
  signature_numerator?: number;
  signature_denominator?: number;
}

/**
 * Builds the properties object to set on a clip
 * @param startBeats - Loop start position in beats
 * @param endBeats - Loop end position in beats
 * @param firstStartBeats - First playback start position in beats
 * @param looping - Whether the clip is looping
 * @param clipName - Clip name
 * @param color - Clip color in hex format
 * @param timeSigNumerator - Time signature numerator
 * @param timeSigDenominator - Time signature denominator
 * @param clipLength - Default clip length in beats (used when endBeats not specified)
 * @returns Clip properties to set
 */
export function buildClipProperties(
  startBeats: number | null,
  endBeats: number | null,
  firstStartBeats: number | null,
  looping: boolean | null,
  clipName: string | undefined,
  color: string | null,
  timeSigNumerator: number,
  timeSigDenominator: number,
  clipLength: number,
): ClipPropertiesToSet {
  const start = startBeats ?? 0;
  const end = endBeats ?? clipLength;
  const createdLength = createdClipLength(clipLength, startBeats);
  // Live keeps firstStart in start_marker, which only a looping clip can
  // separate from loop_start.
  const startMarker =
    firstStartBeats != null &&
    firstStartProblem(firstStartBeats, looping, end) == null
      ? firstStartBeats
      : start;
  const propsToSet: ClipPropertiesToSet = {
    ...clipRegionWrites(
      { loop_end: createdLength, end_marker: createdLength },
      {
        loop_start: start,
        loop_end: end,
        start_marker: startMarker,
        end_marker: end,
      },
    ),
  };

  // Optional properties
  if (clipName) {
    propsToSet.name = clipName;
  }

  if (color != null) {
    propsToSet.color = color;
  }

  if (looping != null) {
    propsToSet.looping = looping ? 1 : 0;
  }

  propsToSet.signature_numerator = timeSigNumerator;
  propsToSet.signature_denominator = timeSigDenominator;

  return propsToSet;
}

/**
 * Why a clip can't use the firstStart sent, or null when it can or none was
 * sent. Live drops a start_marker at or past the end_marker.
 * @param firstStartBeats - The firstStart sent, in beats, or null
 * @param looping - Whether the clip loops
 * @param end - Where the clip's region ends, in beats
 * @returns The reason, or null
 */
export function firstStartProblem(
  firstStartBeats: number | null,
  looping: boolean | null,
  end: number,
): string | null {
  if (firstStartBeats == null) {
    return null;
  }

  if (!looping) {
    return "set looping: true to use it";
  }

  return firstStartBeats < end ? null : "past the clip's content end";
}

/**
 * Why a clip can't start where `start` says, or null when it can. With no
 * `length` the clip ends where its notes do, and Live drops a region start at
 * or past that end.
 * @param startBeats - The start sent, in beats, or null
 * @param clipLength - Where the region ends, in beats
 * @param timeSigNumerator - Clip time signature numerator
 * @param timeSigDenominator - Clip time signature denominator
 * @returns The reason, or null
 */
export function startPastEndProblem(
  startBeats: number | null,
  clipLength: number,
  timeSigNumerator: number,
  timeSigDenominator: number,
): string | null {
  if (startBeats == null || startBeats < clipLength) {
    return null;
  }

  const at = (beats: number): string =>
    abletonBeatsToBarBeat(beats, timeSigNumerator, timeSigDenominator);

  return `start "${at(startBeats)}" is not before the clip's end at ${at(clipLength)}: send a length too, or an earlier start`;
}

/**
 * How long to create a MIDI clip: its region's length. Live's arrangement
 * create lays down this span right away, clearing whatever it covers, so it
 * must not include the start offset: clipLength runs from beat 0 to the
 * region's end. A region before 1|1 ends at or below 0, and Live makes no clip
 * that long.
 * @param clipLength - Where the region ends, in beats
 * @param startBeats - Where the region starts, or null for beat 0
 * @returns The region's length, or clipLength when start is past the end
 */
export function createdClipLength(
  clipLength: number,
  startBeats: number | null,
): number {
  const length = clipLength - (startBeats ?? 0);

  return length > 0 ? length : clipLength;
}

export interface ClipResultObject {
  id: string;
  /** Where the clip is: "t0/s3" in the session, "t0[5|1]" or "t0/l0[5|1]" in
   * the arrangement. Pastes straight back into any path/toPath param. */
  path?: string;
  noteCount?: number;
  /** Notes the transform changed; 0 when it changed none */
  transformed?: number;
  /** Notes the transform removed; not sent when 0 */
  deletedNotes?: number;
  length?: string;
  /** Audio clips only: the warp state Live settled on, when it isn't the one asked for */
  warping?: boolean;
  /** The time signature Live kept, when it isn't the one asked for */
  timeSignature?: string;
  /** The scale Live stores, when it isn't the one asked for */
  scale?: string;
  /** Audio clips only: the values Live kept in place of the ones asked for */
  gainDb?: number;
  pitchShift?: number;
  warpMode?: string;
  /** The palette color Live settled on, when it isn't the one asked for */
  color?: string;
  /** The scenes the destination had to make ("s8-s9"), when it made any. */
  created?: string;
  /** The span on the arrangement, when it isn't `length`: a later clip of the
   * call cut it short, or Live made an audio clip shorter than its sample */
  arrangementLength?: string;
  /** What the call asked for that the clip didn't get, or what it replaced */
  detail?: string;
}

/**
 * Builds the result object for a created clip
 * @param clip - LiveAPI clip object
 * @param trackIndex - Track index
 * @param view - View type (session or arrangement)
 * @param sceneIndex - Scene index for session clips
 * @param notationString - Original notation string
 * @param length - Original length parameter
 * @param timeSigNumerator - Clip time signature numerator
 * @param timeSigDenominator - Clip time signature denominator
 * @param sampleFile - Audio file path (for audio clips)
 * @param transformCounts - What the transform changed and deleted
 * @param color - The color the call asked for, or null when it asked for none
 * @param warping - The warp state the call asked for, or null when it asked for none
 * @returns Clip result object
 */
export function buildClipResult(
  clip: LiveAPI,
  trackIndex: number,
  view: string,
  sceneIndex: number | undefined,
  notationString: string | null,
  length: string | null,
  timeSigNumerator: number,
  timeSigDenominator: number,
  sampleFile: string | null,
  transformCounts: TransformCounts,
  color: string | null,
  warping: boolean | null = null,
): ClipResultObject {
  const landed: LandedColor = color == null ? {} : landedColor(clip, color);
  const clipResult: ClipResultObject = {
    id: clip.id,
  };

  // An arrangement path carries where the clip starts, so nothing else
  // reports it.
  clipResult.path =
    view === "session"
      ? slotPath(trackIndex, sceneIndex as number)
      : objectPathForApi(clip);

  // For MIDI clips: report the count Live actually stored (read back), not the
  // interpreted-input count. Live can drop/merge overlapping same-pitch notes
  // during add_new_notes, so input length can over-report. Mirrors update-clip.
  if (notationString != null) {
    clipResult.noteCount = getClipNoteCount(clip);

    if (transformCounts.transformed != null) {
      clipResult.transformed = transformCounts.transformed;
    }

    if (transformCounts.deletedNotes != null) {
      clipResult.deletedNotes = transformCounts.deletedNotes;
    }

    // Include calculated length if it wasn't provided as input parameter
    if (length == null) {
      const actualClipLength = clip.getProperty("length") as number;

      clipResult.length = abletonBeatsToDuration(
        actualClipLength,
        timeSigNumerator,
        timeSigDenominator,
      );
    }
  }

  // For audio clips: report the region the clip covers, which comes from the
  // sample and not from any arg, plus the warp state when Live didn't settle on
  // the one asked for. `Clip.length` is not used — on an unwarped session clip
  // Live reports the length it would have if still warped (see audioClipTiming).
  if (sampleFile) {
    const timing = audioClipTiming(clip);

    if (timing.warping !== warping) {
      clipResult.warping = timing.warping;
    }

    const regionBeats = timing.endBeats - timing.startBeats;

    clipResult.length = abletonBeatsToDuration(
      regionBeats,
      timeSigNumerator,
      timeSigDenominator,
    );

    // An unwarped clip made just before another clip stops at that clip, so it
    // spans less than its sample.
    const span = view === "session" ? regionBeats : arrangementSpanOf(clip);

    if (Math.abs(span - regionBeats) > SAME_TIME_EPSILON) {
      // A span on the timeline is in the song's meter, not the clip's.
      const song = songMeter();

      clipResult.arrangementLength = abletonBeatsToDuration(
        span,
        song.numerator,
        song.denominator,
      );
    }
  }

  return { ...clipResult, ...landed };
}
