// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { SAME_TIME_EPSILON } from "#src/shared/config.ts";
import {
  abletonBeatsToBarBeat,
  abletonBeatsToDuration,
} from "#src/notation/barbeat/time/barbeat-time.ts";
import { clipRegionBeats } from "#src/tools/clip/read/helpers/clip-region-and-warp.ts";
import { arrangementSpanOf } from "#src/tools/shared/arrangement/arrangement-clip-resize.ts";
import { songMeter } from "#src/tools/shared/validation/helpers/song-meter.ts";
import { differsAtPublishedResolution } from "#src/tools/shared/helpers/read-back-comparison.ts";
import { roundBeats } from "#src/tools/shared/helpers/rounding.ts";
import { type ClipReasons, noteClipReadBack } from "../entries/clip-reasons.ts";

/** The clip's meter. */
interface ClipMeter {
  timeSigNumerator: number;
  timeSigDenominator: number;
}

/** The region a call asked for, in beats; null for what it didn't ask. */
export interface RequestedRegion {
  startBeats: number | null;
  lengthBeats: number | null;
}

/**
 * Read the region back after it was written, and say so on the clip's entry
 * when Live kept a different one (`start`, `length`, in the clip's meter). Live
 * ignores a region it can't hold and keeps the old one, so the write alone
 * doesn't say what the clip has.
 *
 * On the arrangement the region can move the clip's end on the timeline: an
 * unlooped clip spans its region, up to the next clip. So the entry also says
 * how long the clip is now (`arrangementLength`, in the song's meter) when
 * that changed, or when an unlooped clip spans something other than its region.
 * @param clip - The clip
 * @param reasons - What each clip has to say, added to
 * @param region - What the call asked for
 * @param meter - The clip's meter
 * @param meter.timeSigNumerator - Beats per bar
 * @param meter.timeSigDenominator - The beat's note value
 * @param isLooping - Whether the clip loops now, which picks the pair to read
 * @param spanBefore - An arrangement clip's span before the write, in beats;
 *   null for a session clip, or when the call sets the span itself
 */
export function noteRegionReadBack(
  clip: LiveAPI,
  reasons: ClipReasons,
  region: RequestedRegion,
  { timeSigNumerator, timeSigDenominator }: ClipMeter,
  isLooping: boolean,
  spanBefore: number | null = null,
): void {
  if (region.startBeats == null && region.lengthBeats == null) {
    return;
  }

  const isAudioClip = (clip.getProperty("is_audio_clip") as number) > 0;
  const landed = clipRegionBeats(clip, isAudioClip, isLooping);
  const shown: Record<string, string> = {};

  if (
    region.startBeats != null &&
    differsAtPublishedResolution(
      region.startBeats,
      landed.startBeats,
      roundBeats,
      true,
    )
  ) {
    shown.start = abletonBeatsToBarBeat(
      landed.startBeats,
      timeSigNumerator,
      timeSigDenominator,
    );
  }

  const landedLength = landed.endBeats - landed.startBeats;

  if (
    region.lengthBeats != null &&
    differsAtPublishedResolution(
      region.lengthBeats,
      landedLength,
      roundBeats,
      true,
    )
  ) {
    shown.length = abletonBeatsToDuration(
      Math.max(landedLength, 0),
      timeSigNumerator,
      timeSigDenominator,
    );
  }

  if (spanBefore != null) {
    const span = arrangementSpanOf(clip);
    const differs = (beats: number): boolean =>
      Math.abs(span - beats) > SAME_TIME_EPSILON;

    if (differs(spanBefore) || (!isLooping && differs(landedLength))) {
      const song = songMeter();

      shown.arrangementLength = abletonBeatsToDuration(
        span,
        song.numerator,
        song.denominator,
      );
    }
  }

  noteClipReadBack(reasons, clip.id, shown);
}
