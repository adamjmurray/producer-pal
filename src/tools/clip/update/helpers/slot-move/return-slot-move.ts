// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { livePath } from "#src/shared/live-api-path-builders.ts";
import { keepClip } from "#src/tools/clip/helpers/clip-results.ts";
import { recordingSlotBlocker } from "#src/tools/shared/clip/slot-contents/recording-clip.ts";
import { returnSlotPath } from "#src/tools/shared/validation/helpers/object-paths.ts";
import { type ReturnSlotPosition } from "#src/tools/shared/validation/position-parsing.ts";
import {
  type MoveSlot,
  moveBetweenSlots,
  refuseSlotMove,
  type SlotMoveCollectors,
} from "./clip-slot-move.ts";

interface ReturnSlotMoveArgs extends SlotMoveCollectors {
  toSlot: ReturnSlotPosition;
}

/**
 * Move an envelope clip to another return track's clip slot, by Live's own copy
 * and then deleting the original, as a move between slots of regular tracks.
 * @param args - The clip, where it goes, and what the move collects into
 * @param args.clip - The envelope clip to move
 * @param args.toSlot - Destination slot on a return track
 * @param args.updatedClips - Array to collect results
 * @param args.noteResult - Note update result for result
 * @param args.reasons - What each clip has to say beyond its result
 */
export function handleReturnSlotMove(args: ReturnSlotMoveArgs): void {
  const { clip, toSlot } = args;
  // Only an envelope clip gets here, and it always sits in a slot.
  const returnTrackIndex = clip.returnTrackIndex as number;
  const returnClipSlotIndex = clip.returnClipSlotIndex as number;

  // Same slot: no-op
  if (
    returnTrackIndex === toSlot.returnIndex &&
    returnClipSlotIndex === toSlot.sceneIndex
  ) {
    keepClip(clip, args.updatedClips, args.noteResult);

    return;
  }

  // Checked before the slot, so no scene is made to reach a missing track.
  const blocker = returnSlotBlocker(clip, toSlot);

  if (blocker != null) {
    refuseSlotMove(args, blocker);

    return;
  }

  moveBetweenSlots(
    args,
    returnMoveSlot(returnTrackIndex, returnClipSlotIndex),
    returnMoveSlot(toSlot.returnIndex, toSlot.sceneIndex),
  );
}

/**
 * Says why an envelope clip can't move into another return slot, or null when
 * it can.
 * @param clip - The envelope clip to move
 * @param toSlot - Destination slot on a return track
 * @returns The reason, worded for a warning, or null
 */
export function returnSlotBlocker(
  clip: LiveAPI,
  toSlot: ReturnSlotPosition,
): string | null {
  return LiveAPI.from(livePath.returnTrack(toSlot.returnIndex)).exists()
    ? recordingSlotBlocker(clip, toSlot.sceneIndex)
    : `destination ${returnSlotPath(toSlot.returnIndex, toSlot.sceneIndex)} does not exist`;
}

// --- Helpers below main exports ---

/**
 * A return track's slot, as a move reads it.
 * @param returnIndex - The return track
 * @param sceneIndex - The scene
 * @returns The slot, addressed for a move
 */
function returnMoveSlot(returnIndex: number, sceneIndex: number): MoveSlot {
  return {
    path: livePath.returnTrack(returnIndex).clipSlot(sceneIndex),
    text: returnSlotPath(returnIndex, sceneIndex),
    sceneIndex,
  };
}
