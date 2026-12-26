// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { applyCodeToSingleClip } from "#src/tools/clip/code-exec/apply-code-to-clip.ts";
import { droppedDuplicatesNote } from "#src/tools/clip/helpers/notes/clip-entry-notes.ts";
import { type ClipResult } from "#src/tools/clip/helpers/clip-results.ts";
import {
  type ClipReasons,
  ignoreClipParams,
  noteClipReason,
  noteLanded,
} from "../entries/clip-reasons.ts";
import { RENDERED_CHANGES } from "../entries/rendered-changes.ts";
import { reportCodeWriteEffects } from "../notes/muted-note-effects.ts";
import { ignoredText } from "#src/shared/max/ignored-wording.ts";
import { noNotesReason } from "#src/tools/shared/clip/slot-contents/clip-kind.ts";

/**
 * Run the call's `code` on the clips an update just wrote, and say how it went
 * on the clip's own entry.
 * @param updatedClips - The clips the update wrote, the first being the target's
 * @param reasons - What each clip has to say beyond its result, added to
 * @param sourceId - The clip the call named: a failure is filed under it, since
 *   a re-created clip has a new id and the entry is settled by the original
 * @param position - The target's place in the call (for clip.index in user code)
 * @param count - How many targets the call named (for clip.count in user code)
 * @param code - JavaScript code to execute
 */
export async function applyCodeToWrittenClips(
  updatedClips: ClipResult[],
  reasons: ClipReasons,
  sourceId: string,
  position: number,
  count: number,
  code?: string,
): Promise<void> {
  if (code == null) {
    return;
  }

  for (const clipResult of updatedClips) {
    // Code rewrites every note, and a step sequencer or envelope clip has none
    // it can reach.
    const why = noNotesReason(LiveAPI.from(["id", clipResult.id]));

    if (why != null) {
      noteCodeIgnored(reasons, sourceId, why);

      continue;
    }

    const applied = await applyCodeToSingleClip(
      clipResult.id,
      code,
      position,
      count,
      // The entry is the first clip's, so a later piece leaves its id alone
      () =>
        noteLanded(
          reasons,
          RENDERED_CHANGES.notes,
          clipResult === updatedClips[0] ? { id: clipResult.id } : undefined,
        ),
    );

    if (applied != null && "error" in applied) {
      const reason = `code failed: ${applied.error}`;

      // A split's pieces run the same code and fail the same way: say it once.
      if (!reasons.said.get(sourceId)?.includes(reason)) {
        ignoreClipParams(reasons, sourceId, ["code"], reason);
      }
    } else if (applied != null) {
      clipResult.noteCount = applied.noteCount;

      const dropped = droppedDuplicatesNote(applied.droppedDuplicates);

      // A split's pieces run the same code: say it once, like a failure
      if (dropped != null && !reasons.said.get(sourceId)?.includes(dropped)) {
        noteClipReason(reasons, sourceId, dropped);
      }

      // Muted notes are the first clip's to report: its copies carry the same
      // ones, and counting them again would multiply what the code did.
      if (clipResult === updatedClips[0]) {
        reportCodeWriteEffects(
          LiveAPI.from(["id", clipResult.id]),
          reasons,
          sourceId,
          applied.applied,
        );
      }
    }
  }
}

/**
 * Say once that `code` did nothing, however many copies of the clip it met.
 * @param reasons - What each clip has to say beyond its result, added to
 * @param sourceId - The clip the call named
 * @param why - Why the clip's notes can't be reached
 */
function noteCodeIgnored(
  reasons: ClipReasons,
  sourceId: string,
  why: string,
): void {
  const reason = ignoredText("code", why);

  if (!reasons.said.get(sourceId)?.includes(reason)) {
    ignoreClipParams(reasons, sourceId, ["code"], reason);
  }
}
