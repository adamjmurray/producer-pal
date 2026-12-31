// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Writing a track's automation lane over an arrangement clip's span. Live only
// writes a lane when a session clip with envelopes is copied to the
// arrangement, and that copy replaces the clip under it. So the clip is parked
// out of the way, the scratch clip that holds the envelopes is copied over its
// span, the clip that left there is deleted, and the clip is copied back from
// the parked one. The delete comes first because copying an arrangement clip
// onto another can crash Live. Deleting a clip or copying an arrangement clip
// writes nothing to the lane, so the lane keeps what the stamp wrote, and the
// parked copy restores everything the API can't read (MPE and the like).
//
// This runs after the lines are in the scratch clip, so a failure up to the
// parking changes nothing. After that the parked copy is the clip's only
// content: it is deleted only once the clip is back.

import { errorMessage } from "#src/shared/error-message.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { type ClipResult } from "#src/tools/clip/helpers/clip-results.ts";
import { duplicateToArrangementTarget } from "#src/tools/shared/arrangement/arrangement-duplicate-target.ts";
import { clipFromDuplicateResult } from "#src/tools/shared/arrangement/helpers/arrangement-duplicate-result.ts";
import { type ScratchClipContext } from "#src/tools/shared/arrangement/helpers/scratch-clips.ts";
import { appendDetail } from "#src/tools/shared/helpers/entry-details.ts";
import { toLiveApiId } from "#src/tools/shared/helpers/live-api-values.ts";
import { objectPathForApi } from "#src/tools/shared/validation/object-path-for-api.ts";
import { parkingSpot } from "./parking-spot.ts";

/** What to stamp, and where. */
export interface LaneStamp {
  /** The arrangement clip whose span the lane is written over */
  clipId: string;
  trackIndex: number;
  startBeats: number;
  endBeats: number;
  isMidiClip: boolean;
  /** The scratch session clip that holds the envelopes */
  carrierId: string;
}

/** The clips made on the way. */
interface StampClips {
  /** The parked copy of the clip */
  parkedId: string;
  /** The clip the stamp left, when it said which */
  stampedId?: string;
}

type StampContext = Pick<ToolContext, "lanes" | "silenceWavPath">;

/**
 * Stamp the carrier's envelopes onto the lane over the clip, leaving the clip
 * as it was under a new id. The entry says what happened: the new id on
 * success, and on a failure what changed and where the clip is. Never throws.
 * @param entry - The clip's result entry, written to
 * @param stamp - What to stamp, and where
 * @param context - The call's lane view and silence file
 */
export function stampClipLane(
  entry: ClipResult,
  stamp: LaneStamp,
  context: StampContext,
): void {
  const { trackIndex, startBeats, endBeats } = stamp;
  let parkedId: string;
  let stampedId: string | undefined;

  try {
    parkedId = copyOnto(
      trackIndex,
      stamp.clipId,
      parkingSpot(trackIndex, context),
    ).id;
  } catch (error) {
    notWritten(
      entry,
      `couldn't park the clip (${errorMessage(error)}); it and the lane are unchanged`,
    );

    return;
  }

  // The stamp replaces what is under it, so the view has to look again.
  context.lanes?.wrote(
    { kind: "track", trackIndex },
    { start: startBeats, end: endBeats },
  );

  try {
    const stamped = copyOnto(trackIndex, stamp.carrierId, startBeats);

    stampedId = stamped.id;
    // It can end past the span and cut into the next clip.
    context.lanes?.wrote(
      { kind: "track", trackIndex },
      { start: startBeats, end: stamped.getProperty("end_time") as number },
    );
  } catch (error) {
    // A stamp that failed without touching the clip leaves nothing to restore.
    if (clipExists(stamp.clipId)) {
      notWritten(
        entry,
        `couldn't write the lane (${errorMessage(error)}); the clip is unchanged`,
        deleteParked(trackIndex, parkedId),
      );

      return;
    }
  }

  putBack(entry, stamp, { parkedId, stampedId }, context);
}

// --- Helpers below main exports ---

/**
 * Copy the parked clip back in place of the stamped one. Once it is back the
 * parked copy is deleted; if it can't be put back, the parked copy stays and
 * the entry names it, since it now holds the only copy of the clip.
 * @param entry - The clip's result entry, written to
 * @param stamp - What was stamped, and where
 * @param made - The clips made on the way
 * @param context - The call's lane view and silence file
 */
function putBack(
  entry: ClipResult,
  stamp: LaneStamp,
  made: StampClips,
  context: StampContext,
): void {
  const { parkedId, stampedId } = made;
  let restored: LiveAPI;

  try {
    restored = replaceStamped(stamp, made, context);
  } catch (error) {
    // The parked copy is the clip now, so the entry names it.
    nameClip(entry, parkedId);

    appendDetail(
      entry,
      `couldn't put the clip back (${errorMessage(error)}); already changed: the lane was written over the clip; its copy is parked ${parkedAt(parkedId)} (id ${parkedId}), so move it back`,
    );

    if (stampedId != null && clipExists(stampedId)) {
      appendDetail(
        entry,
        `an empty clip was left in its place (id ${stampedId})`,
      );
    }

    return;
  }

  nameClip(entry, restored.id);

  const left = deleteParked(stamp.trackIndex, parkedId);

  if (left != null) {
    appendDetail(entry, left);
  }
}

/**
 * Delete the stamped clip and copy the parked one to its spot.
 * @param stamp - What was stamped, and where
 * @param made - The clips made on the way
 * @param context - The call's lane view and silence file
 * @returns The clip, back in place
 * @throws Error when the stamped clip stays or Live made no copy
 */
function replaceStamped(
  stamp: LaneStamp,
  made: StampClips,
  context: StampContext,
): LiveAPI {
  const { trackIndex, startBeats, isMidiClip } = stamp;
  const { parkedId, stampedId } = made;

  if (stampedId != null) {
    deleteClip(trackIndex, stampedId);

    // Live can refuse without an error, and copying onto the clip can crash it.
    if (clipExists(stampedId)) {
      throw new Error("Live didn't delete the empty clip");
    }

    // The spot is empty now. Don't clear a range as long as the parked copy: it
    // can read longer there than the clip did here, and take the next clip.
    return copyOnto(trackIndex, parkedId, startBeats);
  }

  // What the stamp left has no known id, so clear whatever is in the way.
  return copyMade(
    duplicateToArrangementTarget(
      LiveAPI.from(livePath.track(trackIndex)),
      parkedId,
      startBeats,
      isMidiClip,
      // Only an audio clip needs the silence file, and one without it was
      // refused before anything was touched.
      context as ScratchClipContext,
    ),
  );
}

/**
 * Point the entry at a clip.
 * @param entry - The clip's result entry, written to
 * @param id - The clip it now names
 */
function nameClip(entry: ClipResult, id: string): void {
  const path = pathOf(id);

  entry.id = id;

  if (path == null) {
    delete entry.path;
  } else {
    entry.path = path;
  }
}

/**
 * Copy a clip to the arrangement, over whatever sits at its span. An
 * arrangement clip may only go where nothing is, or Live can crash.
 * @param trackIndex - The track
 * @param sourceId - The clip to copy
 * @param at - Where the copy goes, in beats
 * @returns The copy
 * @throws Error when Live made no copy
 */
function copyOnto(trackIndex: number, sourceId: string, at: number): LiveAPI {
  // Arrangement edits leave a track object stale, so each copy starts fresh.
  return copyMade(
    clipFromDuplicateResult(
      LiveAPI.from(livePath.track(trackIndex)).call(
        "duplicate_clip_to_arrangement",
        toLiveApiId(sourceId),
        at,
      ),
    ),
  );
}

/**
 * @param copy - What Live answered a copy with
 * @returns The copy
 * @throws Error when Live made no copy
 */
function copyMade(copy: LiveAPI): LiveAPI {
  if (!copy.exists()) {
    throw new Error("Live made no copy");
  }

  return copy;
}

/**
 * @param trackIndex - The track
 * @param id - The arrangement clip to delete
 */
function deleteClip(trackIndex: number, id: string): void {
  LiveAPI.from(livePath.track(trackIndex)).call("delete_clip", toLiveApiId(id));
}

/**
 * Delete the parked copy.
 * @param trackIndex - The track
 * @param parkedId - The parked copy
 * @returns What it left behind, or undefined when it is gone
 */
function deleteParked(
  trackIndex: number,
  parkedId: string,
): string | undefined {
  try {
    deleteClip(trackIndex, parkedId);

    return undefined;
  } catch (error) {
    return `left a copy of the clip parked ${parkedAt(parkedId)} (id ${parkedId}): ${errorMessage(error)}; delete it`;
  }
}

/**
 * @param entry - The clip's result entry, written to
 * @param why - Why nothing was written
 * @param more - What else the failure left, if anything
 */
function notWritten(entry: ClipResult, why: string, more?: string): void {
  entry.envelopes = 0;
  appendDetail(entry, `not written: ${why}`);

  if (more != null) {
    appendDetail(entry, more);
  }
}

/**
 * @param id - A clip
 * @returns Whether it is still in the Set, by a fresh look-up
 */
function clipExists(id: string): boolean {
  return LiveAPI.from(id).exists();
}

/**
 * @param id - A clip
 * @returns Where it sits, spelled as a path, by a fresh look-up
 */
function pathOf(id: string): string | undefined {
  return objectPathForApi(LiveAPI.from(id));
}

/**
 * @param id - The parked copy
 * @returns Where it sits, in words: its path, or that it is past the end
 */
function parkedAt(id: string): string {
  const path = pathOf(id);

  return path == null ? "past the end of the arrangement" : `at ${path}`;
}
