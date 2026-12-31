// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type Target } from "#src/tools/shared/write-pipeline/write-pipeline-types.ts";
import { refuseUnreadableNoteEdits } from "../notes/note-edit-refusal.ts";
import { type ClipRun } from "./clip-run.ts";
import { cutBlocker } from "./cut-clip.ts";
import { type ClipCall, type SplitRequest } from "./parse-clip-call.ts";
import { type ClipPayload } from "./resolve-clip-targets.ts";

/**
 * Refuse a call whose note edits can't be read, before anything is cut or
 * written. Each clip is read in the meter it will have, so a range that only
 * fits some meters isn't refused for the clips it fits: the ones it doesn't
 * fit are skipped, each at its own turn, with nothing written to them.
 * @param call - The update-clip call
 * @param targets - The call's targets, in the order named
 * @param run - The call's shared state
 * @returns The call, checked
 * @throws Error when a note edit can't be read
 */
export function checkClipUpdate(
  call: ClipCall,
  targets: Array<Target<ClipPayload>>,
  run: ClipRun,
): ClipCall {
  const { args } = call;
  // A clip named twice is read once, as its last mention asks.
  const requestedIndexById = new Map<string, number>();
  const clips: LiveAPI[] = [];

  for (const [index, target] of targets.entries()) {
    if (target.skip == null) {
      requestedIndexById.set(target.data.clip.id, index);
    }
  }

  for (const [index, target] of targets.entries()) {
    if (
      target.skip == null &&
      requestedIndexById.get(target.data.clip.id) === index
    ) {
      clips.push(target.data.clip);
    }
  }

  const unreadable = refuseUnreadableNoteEdits({
    clips,
    noteEdits: {
      notationString: args.notes,
      transformString: args.transforms,
      preTransformString: args.preTransforms,
      context: run.context,
    },
    timeSignature: args.timeSignature,
    targetCount: call.named.length,
    requestedIndexById,
    splitting: call.split != null,
  });

  run.refused = unreadable;

  if (call.split != null) {
    planCuts(clips, call.split, run);
  }

  return call;
}

/**
 * Note which clips the cut is to measure and where the ones it can't cut sit,
 * for what it says of the call as a whole once every clip has been reached.
 * @param clips - The call's clips
 * @param split - The call's split
 * @param run - The call's shared state, added to
 */
function planCuts(clips: LiveAPI[], split: SplitRequest, run: ClipRun): void {
  for (const clip of clips) {
    if (cutBlocker(clip, split) == null) {
      run.splitCount++;
    } else if ((clip.getProperty("is_arrangement_clip") as number) > 0) {
      // A session clip has no place on the timeline, so it spans nothing.
      const start = clip.getProperty("start_time") as number;
      const end = clip.getProperty("end_time") as number;

      run.uncuttable.push({
        clipId: clip.id,
        clipArrangementStart: start,
        clipLength: end - start,
      });
    }
  }
}
