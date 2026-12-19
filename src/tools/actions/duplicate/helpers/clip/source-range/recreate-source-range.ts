// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A range copy onto a take lane. Live's duplicate can't place a clip there, so
// the range is cut as for the main lane, in the holding area, and the lane clip
// is re-created from that piece. The piece is removed as soon as the lane clip
// exists.

import { SAME_TIME_EPSILON } from "#src/shared/config.ts";
import {
  removeTempArrangementClip,
  type ScratchClipContext,
} from "#src/tools/shared/arrangement/helpers/scratch-clips.ts";
import { recreateClip } from "#src/tools/shared/clip/recreate-clip.ts";
import { toLiveApiId } from "#src/tools/shared/helpers/live-api-values.ts";
import { copyLengthBeats } from "../arrangement-length.ts";
import { withPlayableSource } from "./range-source.ts";
import {
  crossedNotes,
  stageInHolding,
  withScratchReporter,
} from "./range-staging.ts";

/** One range copy onto a take lane. */
export interface SourceRangeRecreate {
  source: LiveAPI;
  /** The destination track: its main lane holds the piece while it is made */
  track: LiveAPI;
  /** The take lane the copy lands on */
  lane: LiveAPI;
  /** Where the copy lands, in Ableton beats */
  startBeats: number;
  /** Beats of the source's playback the copy leaves off its front */
  offsetBeats: number;
  /** How long the copy is; the rest of the clip when unset */
  lengthBeats?: number;
  /** A whole clip cut short, not a range (see RangeEdges) */
  whole?: boolean;
  name: string | undefined;
  color: string | undefined;
  /** What the re-creates lost, added to */
  losses: string[];
  /** Where to say a scratch clip couldn't be removed */
  report: (message: string) => void;
  context: Partial<ToolContext & ScratchClipContext>;
}

/** The lane clip, and what the range says about it. */
export interface RecreatedRange {
  clip: LiveAPI;
  /** Whether the length asked for is past what the range keeps of the clip */
  grows: boolean;
  /** What the range's edges did to the notes */
  notes: string[];
}

/**
 * Re-create the range of a clip on a take lane, at what the range keeps of the
 * clip. A longer length is grown after, which the caller does.
 * @param request - What to copy, and where
 * @returns The lane clip
 * @throws PartialRecreateError when the clip landed but couldn't be filled
 */
export function recreateSourceRange(
  request: SourceRangeRecreate,
): RecreatedRange {
  const { source, track, lane, startBeats, offsetBeats, context } = request;
  const lengthBeats =
    request.lengthBeats ?? copyLengthBeats(source) - offsetBeats;

  return withPlayableSource(
    {
      source,
      track,
      clearBeats: startBeats + lengthBeats,
      toTakeLane: true,
      losses: request.losses,
      report: request.report,
      context,
    },
    (playable, past) => {
      const staged = stageInHolding(playable, lengthBeats, {
        ...request,
        past,
      });

      try {
        const clip = recreateClip(
          LiveAPI.from(toLiveApiId(staged.holdingClipId)),
          lane,
          startBeats,
          request.name,
          request.color,
          request.losses,
          withScratchReporter(context, request.report),
        );

        return {
          clip,
          grows: lengthBeats > staged.keptBeats + SAME_TIME_EPSILON,
          notes: crossedNotes(staged.crossed),
        };
      } finally {
        removeTempArrangementClip(track, staged.holdingClipId, request.report);
      }
    },
  );
}
