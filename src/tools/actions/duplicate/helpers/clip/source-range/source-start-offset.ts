// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import {
  abletonBeatsToBarBeat,
  barBeatToAbletonBeats,
  readBarBeat,
  validateBarBeatPosition,
} from "#src/notation/barbeat/time/barbeat-time.ts";
import { errorMessage } from "#src/shared/error-message.ts";
import { SAME_TIME_EPSILON } from "#src/shared/config.ts";
import {
  markerBeats,
  markerBeatsPerUnit,
  markerClampSeconds,
} from "#src/tools/clip/helpers/audio-clip-timing.ts";
import { copyLengthBeats } from "../arrangement-length.ts";

/**
 * How far into a clip's playback `sourceStart` falls: the beats a copy of the
 * clip has to lose from its front to start there.
 *
 * A looping clip plays from its start marker to the loop end, then repeats the
 * loop, so a position before the start marker but inside the loop is reached
 * after the first pass, and one past the loop end is the same place a pass
 * earlier. An unwarped audio clip is measured at the song tempo.
 * @param source - The clip being copied
 * @param sourceStart - bar|beat in the clip's own time and meter
 * @returns Beats from the clip's start, 0 when the position is its start
 * @throws Error when the clip never plays that position
 */
export function sourceStartOffset(
  source: LiveAPI,
  sourceStart: string,
): number {
  const [numerator, denominator] = clipMeter(source);
  const position = barBeatToAbletonBeats(sourceStart, numerator, denominator);
  const scale = {
    beatsPerMarkerUnit: markerBeatsPerUnit(source),
    markerClampSeconds: markerClampSeconds(source),
  };
  const start = markerBeats(source, "start_marker", scale);
  const own = copyLengthBeats(source);
  let offset = position - start;

  if ((source.getProperty("looping") as number) > 0) {
    const loopStart = markerBeats(source, "loop_start", scale);
    const loopLength = markerBeats(source, "loop_end", scale) - loopStart;

    offset = wrappedOffset(offset, position - loopStart, loopLength, own);
  }

  if (offset < -SAME_TIME_EPSILON) {
    const clipStart = abletonBeatsToBarBeat(start, numerator, denominator);

    throw new Error(
      `sourceStart ${sourceStart} is before the clip's start (${clipStart})`,
    );
  }

  if (offset > own - SAME_TIME_EPSILON) {
    throw new Error(`sourceStart ${sourceStart} is at or past the clip's end`);
  }

  return offset < SAME_TIME_EPSILON ? 0 : offset;
}

/**
 * Refuse a `sourceStart` that isn't a bar|beat position, before any copy.
 * @param sourceStart - One copy's sourceStart
 * @throws Error when it won't read
 */
export function refuseUnreadableSourceStart(sourceStart: string): void {
  try {
    validateBarBeatPosition(sourceStart);
    // Only the format is checked here: the meter is each clip's own.
    readBarBeat(sourceStart);
  } catch (error) {
    throw new Error(`sourceStart: ${errorMessage(error)}`, { cause: error });
  }
}

/**
 * How long a copy starting at `sourceStart` is when no length is asked for:
 * the rest of the clip.
 * @param source - The clip being copied
 * @param sourceStart - bar|beat in the clip, or undefined for the whole clip
 * @returns Length in beats
 * @throws Error when the clip never plays that position
 */
export function rangeCopyLengthBeats(
  source: LiveAPI,
  sourceStart: string | undefined,
): number {
  const own = copyLengthBeats(source);

  return sourceStart == null
    ? own
    : own - sourceStartOffset(source, sourceStart);
}

// --- Helpers below main exports ---

/**
 * @param clip - The clip
 * @returns Its time signature, 4/4 when it reports none
 */
function clipMeter(clip: LiveAPI): [number, number] {
  const [numerator, denominator] = (clip.timeSignature ?? "4/4")
    .split("/")
    .map(Number);

  return [numerator as number, denominator as number];
}

/**
 * Bring a looping clip's offset inside the copy, when the loop reaches it.
 * @param offset - Beats from the start marker, possibly outside the copy
 * @param intoLoop - Beats from the loop start
 * @param loopLength - The loop's length
 * @param own - The copy's length
 * @returns The offset inside the copy, or the one given when the loop never
 *   plays that position
 */
function wrappedOffset(
  offset: number,
  intoLoop: number,
  loopLength: number,
  own: number,
): number {
  if (loopLength <= SAME_TIME_EPSILON) {
    return offset;
  }

  // Before the start marker but inside the loop: played after the first pass.
  if (offset < -SAME_TIME_EPSILON && intoLoop > -SAME_TIME_EPSILON) {
    return offset + loopLength;
  }

  if (offset > own - SAME_TIME_EPSILON) {
    const passes =
      Math.floor((offset - own + SAME_TIME_EPSILON) / loopLength) + 1;
    const wrapped = offset - passes * loopLength;

    // A copy shorter than its loop has no earlier pass to stand in.
    return wrapped < -SAME_TIME_EPSILON ? offset : wrapped;
  }

  return offset;
}
