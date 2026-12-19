// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import {
  abletonBeatsToDuration,
  durationToAbletonBeats,
} from "#src/notation/barbeat/time/barbeat-time.ts";
import { errorMessage } from "#src/shared/error-message.ts";
import { clipLengthBeats } from "#src/tools/clip/helpers/audio-clip-timing.ts";
import { updateClip } from "#src/tools/clip/update/update-clip.ts";
import { duplicateToArrangementTarget } from "#src/tools/shared/arrangement/arrangement-duplicate-target.ts";
import {
  laneViewOf,
  trackLane,
} from "#src/tools/shared/arrangement/helpers/arrangement-lane-view.ts";
import { refuseEmptyLength } from "#src/tools/shared/schema/refuse-empty-length.ts";
import { toLiveApiId } from "#src/tools/shared/helpers/live-api-values.ts";
import { type ScratchClipContext } from "#src/tools/shared/arrangement/helpers/scratch-clips.ts";
import { createShortenedClipInHolding } from "#src/tools/shared/arrangement/arrangement-holding-clip.ts";
import {
  holdingAreaStartOnTrack,
  moveClipFromHolding,
} from "#src/tools/shared/arrangement/arrangement-duplicate-workaround.ts";
import { withoutWriteEffects } from "#src/tools/shared/arrangement/helpers/arrangement-write-effects.ts";
import {
  carriesAutomation,
  stampAutomation,
  withLaneWriteNote,
} from "./lane-automation/stamp-automation.ts";
import {
  finishCopy,
  readCopyBack,
  type MinimalClipInfo,
} from "../minimal-clip-info.ts";

/**
 * Parse arrangementLength from `[<count>bar+]n<fraction>` duration format to absolute beats
 * @param arrangementLength - Duration string (e.g. "2bar" for exactly two bars)
 * @param timeSigNumerator - Time signature numerator
 * @param timeSigDenominator - Time signature denominator
 * @returns Length in Ableton beats
 */
export function parseArrangementLength(
  arrangementLength: string,
  timeSigNumerator: number,
  timeSigDenominator: number,
): number {
  try {
    const arrangementLengthBeats = durationToAbletonBeats(
      arrangementLength,
      timeSigNumerator,
      timeSigDenominator,
    );

    refuseEmptyLength(
      arrangementLength,
      arrangementLengthBeats,
      "arrangementLength",
    );

    return arrangementLengthBeats;
  } catch (error) {
    const msg = errorMessage(error);

    if (msg.includes("Invalid duration format")) {
      throw new Error(msg, { cause: error });
    }

    throw error;
  }
}

/**
 * Copy a clip to the arrangement at the length asked for. A session clip with
 * automation, copied at another length than its own, has the lane written for
 * the span first (see stamp-automation.ts) and is placed from a copy that
 * carries none.
 * @param sourceClip - The source clip to duplicate
 * @param track - The track to create the copy on
 * @param arrangementStartBeats - Start time in Ableton beats (quarter notes, 0-based)
 * @param arrangementLengthBeats - Total length to fill in Ableton beats (quarter notes)
 * @param songTimeSigNumerator - Song time signature numerator (re-encodes length for updateClip)
 * @param songTimeSigDenominator - Song time signature denominator (re-encodes length for updateClip)
 * @param name - Optional name for the copy
 * @param context - Context object with silenceWavPath (the adapter always sets it)
 * @param color - Optional color for the copy
 * @returns The copy, or undefined when Live made none
 */
export async function createClipForLength(
  sourceClip: LiveAPI,
  track: LiveAPI,
  arrangementStartBeats: number,
  arrangementLengthBeats: number,
  songTimeSigNumerator: number,
  songTimeSigDenominator: number,
  name?: string,
  context: Partial<ToolContext & ScratchClipContext> = {},
  color?: string,
): Promise<MinimalClipInfo | undefined> {
  const copyFrom = (clip: LiveAPI): Promise<MinimalClipInfo | undefined> =>
    copyForLength(
      clip,
      track,
      arrangementStartBeats,
      arrangementLengthBeats,
      songTimeSigNumerator,
      songTimeSigDenominator,
      name,
      context,
      color,
    );

  if (
    !carriesAutomation(
      sourceClip,
      arrangementLengthBeats,
      copyLengthBeats(sourceClip),
    )
  ) {
    return await withLaneWriteNote(
      sourceClip,
      track,
      await copyFrom(sourceClip),
      context,
    );
  }

  return await stampAutomation(
    {
      source: sourceClip,
      track,
      startBeats: arrangementStartBeats,
      lengthBeats: arrangementLengthBeats,
      context,
    },
    copyFrom,
  );
}

/**
 * Copy a clip to the arrangement at the length asked for, by holding area when
 * it is shorter and by update-clip when it is longer.
 * @param sourceClip - The clip to copy
 * @param track - The track to create the copy on
 * @param arrangementStartBeats - Start time in Ableton beats
 * @param arrangementLengthBeats - Total length to fill in Ableton beats
 * @param songTimeSigNumerator - Song time signature numerator
 * @param songTimeSigDenominator - Song time signature denominator
 * @param name - Optional name for the copy
 * @param context - Context object with silenceWavPath
 * @param color - Optional color for the copy
 * @returns The copy, or undefined when Live made none
 */
async function copyForLength(
  sourceClip: LiveAPI,
  track: LiveAPI,
  arrangementStartBeats: number,
  arrangementLengthBeats: number,
  songTimeSigNumerator: number,
  songTimeSigDenominator: number,
  name: string | undefined,
  context: Partial<ToolContext & ScratchClipContext>,
  color: string | undefined,
): Promise<MinimalClipInfo | undefined> {
  const sourceClipLength = copyLengthBeats(sourceClip);
  const isMidiClip = sourceClip.getProperty("is_midi_clip") === 1;

  if (arrangementLengthBeats < sourceClipLength) {
    // Case 1: Shortening - use holding area approach (preserves clip data including envelopes)
    // The holding copy is what gets moved onto the target, so it must not be
    // sitting there already: moveClipFromHolding would read that as a
    // self-overlap and skip the clear it needs to avoid the Ableton crash.
    // Read the track each time — a multi-position duplicate places copies as it
    // goes, and one of them may already be where an earlier start pointed.
    const holdingStart = holdingAreaStartOnTrack(
      track,
      arrangementStartBeats + arrangementLengthBeats,
      context,
    );

    const { holdingClipId } = createShortenedClipInHolding(
      sourceClip,
      track,
      arrangementLengthBeats,
      holdingStart,
      isMidiClip,
      context as ScratchClipContext,
    );
    const newClip = moveClipFromHolding(
      holdingClipId,
      track,
      arrangementStartBeats,
      isMidiClip,
      context as ScratchClipContext,
    );

    return finishCopy(newClip, name, color);
  }

  // Case 2: Lengthening or exact length - delegate to update-clip (handles looped/unlooped, MIDI/audio, etc.)
  // Routes a self-overlapping source through the holding area (overwrite
  // semantics) instead of skipping; clears other overlapping clips otherwise.
  const newClip = duplicateToArrangementTarget(
    track,
    sourceClip.id,
    arrangementStartBeats,
    isMidiClip,
    context as ScratchClipContext,
    sourceClip,
  );

  // Skip a silent Ableton dup failure (["id", 0]) rather than lengthen/label a
  // phantom clip, matching the no-length path. The caller reports the missing
  // copy on the destination's own entry.
  if (!newClip.exists()) {
    return undefined;
  }

  if (arrangementLengthBeats > sourceClipLength) {
    return await lengthenCopy(
      track,
      newClip.id,
      arrangementLengthBeats,
      songTimeSigNumerator,
      songTimeSigDenominator,
      name,
      color,
      context,
    );
  }

  return finishCopy(newClip, name, color);
}

/**
 * Lengthen a placed copy through update-clip and read it back. The copy
 * exists, so a failure reading it back goes on its entry.
 * @param args - {@link lengthenAndRead}'s
 * @returns The copy's entry, or undefined when update-clip names no clip on the track
 */
export async function lengthenCopy(
  ...args: Parameters<typeof lengthenAndRead>
): Promise<MinimalClipInfo | undefined> {
  try {
    return await lengthenAndRead(...args);
  } catch (error) {
    return {
      id: args[1],
      detail: `couldn't finish reading the copy: ${errorMessage(error)}`,
    };
  }
}

/**
 * Lengthen a copy through update-clip and read it back.
 * @param track - Track containing the clip
 * @param newClipId - ID of the new clip to lengthen
 * @param targetBeats - Target length in beats
 * @param songTimeSigNumerator - Song time signature numerator (re-encodes length)
 * @param songTimeSigDenominator - Song time signature denominator (re-encodes length)
 * @param name - Optional name
 * @param color - Optional color
 * @param context - Context object
 * @returns The copy's entry, or undefined when update-clip names no clip on the track
 */
async function lengthenAndRead(
  track: LiveAPI,
  newClipId: string,
  targetBeats: number,
  songTimeSigNumerator: number,
  songTimeSigDenominator: number,
  name: string | undefined,
  color: string | undefined,
  context: Partial<ToolContext & ScratchClipContext>,
): Promise<MinimalClipInfo | undefined> {
  // Re-encode the target length in the SONG time signature — the same meter
  // updateClip's parser decodes arrangementLength with — so a bar-aligned length
  // round-trips to the same beats even when the clip's own meter differs.
  const arrangementLength = abletonBeatsToDuration(
    targetBeats,
    songTimeSigNumerator,
    songTimeSigDenominator,
  );

  // One id in, so update-clip answers with one entry.
  const entries = await resizeCopy(
    newClipId,
    arrangementLength,
    name,
    color,
    context,
  );
  // Whether it is on the track comes from the call's lane view, so no clip on
  // it is looked up but the one asked about.
  const onTrack = new Set(
    laneViewOf(context)
      .clips(trackLane(track), track)
      .map(({ id }) => id),
  );
  const clipObj = entries.find(({ id }) => onTrack.has(id));

  if (clipObj == null) {
    return undefined;
  }

  // The copy's entry keeps update-clip's detail but never its `ok: false`: the
  // copy was made. What the lengthening cleared is left out: the call's ledger
  // reports what the whole copy did, and the clips update-clip names can be
  // fragments the copy itself just made.
  const copy = readCopyBack(LiveAPI.from(toLiveApiId(clipObj.id)), () =>
    withoutWriteEffects(clipObj.detail),
  );

  // update-clip read the color back, so the palette color it landed on is
  // already known.
  if (clipObj.color != null) {
    copy.color = clipObj.color;
  }

  return copy;
}

/**
 * Resize one copy through update-clip, putting a refusal on its entry instead
 * of letting it escape. A lone target update-clip can't resize throws, and that
 * throw would fail a duplicate whose copies are all made.
 * @param clipId - The copy to resize
 * @param arrangementLength - The length to give it
 * @param name - Optional name
 * @param color - Optional color
 * @param context - Tool execution context
 * @returns update-clip's entries, or the copy with the reason it wasn't resized
 */
export async function resizeCopy(
  clipId: string,
  arrangementLength: string,
  name: string | undefined,
  color: string | undefined,
  context: Partial<ToolContext & ScratchClipContext>,
): Promise<{ id: string; color?: string; detail?: string }[]> {
  try {
    const result = await updateClip(
      { ids: clipId, arrangementLength, name, color },
      context,
    );

    return (Array.isArray(result) ? result : [result]) as {
      id: string;
      color?: string;
      detail?: string;
    }[];
  } catch (error) {
    return [{ id: clipId, detail: errorMessage(error) }];
  }
}

/**
 * How long a plain `duplicate_clip_to_arrangement` copy of a clip comes out.
 * Not the clip's `length`, which is the loop length for a looped clip: an
 * arrangement clip copies its whole span, and a looped session clip plays its
 * pre-roll (start marker before loop start) once before the loop.
 * @param clip - The clip to copy
 * @returns The copy's length in beats
 */
export function copyLengthBeats(clip: LiveAPI): number {
  if (clip.getProperty("is_arrangement_clip") === 1) {
    return (
      (clip.getProperty("end_time") as number) -
      (clip.getProperty("start_time") as number)
    );
  }

  // Only MIDI and warped audio loop, so these markers are beats.
  if ((clip.getProperty("looping") as number) > 0) {
    const preRoll =
      (clip.getProperty("loop_start") as number) -
      (clip.getProperty("start_marker") as number);

    return clipLengthBeats(clip) + Math.max(0, preRoll);
  }

  return clipLengthBeats(clip);
}
