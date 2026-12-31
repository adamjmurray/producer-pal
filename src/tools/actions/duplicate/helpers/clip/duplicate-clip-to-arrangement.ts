// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { idDoesNotExist } from "#src/tools/shared/validation/id-validation.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { duplicateToArrangementTarget } from "#src/tools/shared/arrangement/arrangement-duplicate-target.ts";
import { type ScratchClipContext } from "#src/tools/shared/arrangement/helpers/scratch-clips.ts";
import { finishCopy, type MinimalClipInfo } from "../minimal-clip-info.ts";
import { type CopyAttempt } from "./duplicate-one-copy.ts";
import { withLaneWriteNote } from "./lane-automation/stamp-automation.ts";
import {
  copyLengthBeats,
  createClipForLength,
  parseArrangementLength,
} from "./arrangement-length.ts";
import { copySourceRange } from "./source-range/copy-source-range.ts";
import { sourceStartOffset } from "./source-range/source-start-offset.ts";
import { requireTrackIndex } from "#src/tools/shared/validation/object-path-for-api.ts";

/**
 * Duplicate a clip to the arrangement view
 * @param clipId - Clip ID to duplicate
 * @param arrangementStartBeats - Start position in beats
 * @param destTrackIndex - Track to place the copy on (may differ from the source's)
 * @param name - Optional name for the duplicated clip
 * @param color - Optional color for the duplicated clip
 * @param arrangementLength - Optional length (<count>bar, n<fraction>, or <count>bar+n<fraction>)
 * @param songTimeSigNumerator - Song time signature numerator (resolves arrangementLength bars)
 * @param songTimeSigDenominator - Song time signature denominator (resolves arrangementLength bars)
 * @param context - Context object with silenceWavPath
 * @param sourceClip - The clip, when the caller already resolved it
 * @param tracks - The destination tracks, keyed by index
 * @param sourceStart - bar|beat in the clip where the copy starts
 * @returns The copy, or why the destination got none
 */
export async function duplicateClipToArrangement(
  clipId: string,
  arrangementStartBeats: number,
  destTrackIndex?: number,
  name?: string,
  color?: string,
  arrangementLength?: string,
  songTimeSigNumerator = 4,
  songTimeSigDenominator = 4,
  context: Partial<ToolContext & ScratchClipContext> = {},
  sourceClip: LiveAPI | null = null,
  tracks: Map<number, LiveAPI> = new Map(),
  sourceStart?: string,
): Promise<CopyAttempt> {
  // Support "id {id}" (such as returned by childIds()) and id values directly.
  // A source hoisted across the copies of one call stays good: Live's
  // arrangement duplicate never destroys its own source — measured on 12.4.3,
  // an exact self-cover no-ops and hands back the source's own id — and
  // clearClipAtDuplicateTarget refuses to clear it. That matters because
  // exists() could not tell us otherwise: a dead handle keeps its id
  // (dev/live-api/object-reuse.md).
  const clip = sourceClip ?? LiveAPI.from(clipId);

  if (!clip.exists()) {
    throw new Error(idDoesNotExist(clipId));
  }

  const trackIndex = destTrackIndex ?? requireTrackIndex(clip);

  const track =
    tracks.get(trackIndex) ?? LiveAPI.from(livePath.track(trackIndex));
  let copy: MinimalClipInfo | undefined;
  // A start at the clip's own start is a plain copy.
  const offsetBeats =
    sourceStart == null ? 0 : sourceStartOffset(clip, sourceStart);

  if (offsetBeats > 0) {
    copy = await copySourceRange({
      source: clip,
      track,
      startBeats: arrangementStartBeats,
      offsetBeats,
      lengthBeats:
        arrangementLength == null
          ? undefined
          : parseArrangementLength(
              arrangementLength,
              songTimeSigNumerator,
              songTimeSigDenominator,
            ),
      meter: {
        numerator: songTimeSigNumerator,
        denominator: songTimeSigDenominator,
      },
      name,
      color,
      context,
    });
  } else if (arrangementLength != null) {
    // Resolve bars against the SONG meter, consistent with every other
    // arrangement-facing surface (create/update clip, read-clip read-back). The
    // clip's own meter governs its internal notation, not its arrangement span.
    const arrangementLengthBeats = parseArrangementLength(
      arrangementLength,
      songTimeSigNumerator,
      songTimeSigDenominator,
    );

    copy = await createClipForLength(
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
  } else {
    // No length specified - use original behavior. Routes a self-overlapping
    // source through the holding area (overwrite semantics) instead of skipping;
    // clears other overlapping clips otherwise.
    const isMidiClip = clip.getProperty("is_midi_clip") === 1;

    const newClip = duplicateToArrangementTarget(
      track,
      clip.id,
      arrangementStartBeats,
      isMidiClip,
      context as ScratchClipContext,
      clip,
    );

    // Skip a silent Ableton dup failure (["id", 0]) rather than push a phantom
    // clip, matching the guard in update-clip.
    if (newClip.exists()) {
      copy = await withLaneWriteNote(
        clip,
        track,
        finishCopy(newClip, name, color),
        () => copyLengthBeats(clip),
        context,
      );
    }
  }

  // Nothing landed: Live declines a duplicate it can't do without raising.
  return copy == null ? { refused: "Live made no copy there" } : { copy };
}
