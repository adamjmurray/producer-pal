// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { applyCodeToSingleClip } from "#src/tools/clip/code-exec/apply-code-to-clip.ts";
import {
  droppedDuplicatesNote,
  notesShortenedNote,
} from "#src/tools/clip/helpers/notes/clip-entry-notes.ts";
import { countShortenedNotes } from "#src/tools/clip/helpers/notes/same-pitch-overlap.ts";
import { appendDetail } from "#src/tools/shared/helpers/entry-details.ts";
import { type ClipResultObject } from "./created-clip-result.ts";

/**
 * Run the call's code on a clip just created, putting what came of it on the
 * clip's own entry: the new note count, a failure, dropped duplicate notes, or notes Live cut short.
 * @param clipResult - The created clip's entry
 * @param code - The code to run
 * @param index - The clip's place in the whole create call
 * @param count - How many clips the call creates
 * @param onLanded - Called once the code's notes have changed the clip
 */
export async function applyCodeToCreatedClip(
  clipResult: ClipResultObject,
  code: string,
  index: number,
  count: number,
  onLanded: () => void,
): Promise<void> {
  const applied = await applyCodeToSingleClip(
    clipResult.id,
    code,
    index,
    count,
    onLanded,
  );

  if (applied == null) {
    return;
  }

  if ("error" in applied) {
    appendDetail(clipResult, `code failed: ${applied.error}`);

    return;
  }

  clipResult.noteCount = applied.noteCount;

  const dropped = droppedDuplicatesNote(applied.droppedDuplicates);

  if (dropped != null) {
    appendDetail(clipResult, dropped);
  }

  const shortened = notesShortenedNote(
    countShortenedNotes(
      LiveAPI.from(["id", clipResult.id]),
      applied.applied.written,
    ),
  );

  if (shortened != null) {
    appendDetail(clipResult, shortened);
  }
}
