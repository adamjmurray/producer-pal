// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { livePath } from "#src/shared/live-api-path-builders.ts";
import { type SampleAudioDecode } from "#src/shared/max/contracts/sample-audio-contract.ts";
import { maxError } from "#src/shared/max/v8-max-console.ts";
import {
  emptyBuffer,
  type PatchObject,
  patchObject,
  sampleDecodeBuffer,
  writeBuffer,
} from "./sample-decode-buffer.ts";

/** Scripting name of the device's `live.drop`, which decrypts a file. */
export const SAMPLE_DECODER = "sample-decoder";

/**
 * Have Live decrypt one of Ableton's AIFFs and Max write it as a WAV. It all
 * finishes inside this call: `live.drop` loads the `buffer~` through the patch,
 * and the WAV is written before `writewave` returns.
 * @param sourceFile - Absolute path of the encrypted file
 * @param decode - Where to write the WAV, and its sample format
 * @returns Whether Live decoded it
 */
export function decodeEncryptedAiff(
  sourceFile: string,
  decode: SampleAudioDecode,
): boolean {
  const drop = patchObject(SAMPLE_DECODER);
  const buffer = sampleDecodeBuffer();

  // A Set can hold an older device, whose patch has neither.
  if (drop == null || buffer == null) {
    return false;
  }

  try {
    return decodeThenUndo(drop, buffer, sourceFile, decode);
  } catch (error) {
    maxError(`Could not decode ${sourceFile}: ${String(error)}`);

    return false;
  }
}

/**
 * `live.drop` is a Live parameter, so setting or clearing it adds a step to the
 * user's undo history. Undoing those steps before this returns leaves the
 * history as it was, and `live.drop` holding what it held before.
 * @param drop - The `live.drop`
 * @param buffer - The `buffer~` it loads
 * @param sourceFile - Absolute path of the encrypted file
 * @param decode - Where to write the WAV, and its sample format
 * @returns Whether Live decoded it
 */
function decodeThenUndo(
  drop: PatchObject,
  buffer: PatchObject,
  sourceFile: string,
  decode: SampleAudioDecode,
): boolean {
  let steps = 0;

  try {
    if (holdsFile(drop)) {
      drop.message("clear");
      steps++;
    }

    // `buffer~` keeps its old audio when a load fails, so drop that first.
    emptyBuffer(buffer);

    // The patch sends `buffer~` its `replace`. Never send one from here: with
    // no file name it opens a dialog that blocks all of Max.
    drop.message("set", sourceFile);

    // A missing file leaves it empty, and adds no undo step.
    if (!holdsFile(drop)) {
      return false;
    }

    steps++;

    return writeBuffer(buffer, decode);
  } finally {
    try {
      undoSteps(drop, steps);
    } finally {
      emptyBuffer(buffer);
    }
  }
}

/**
 * @param drop - The `live.drop`
 * @returns Whether it holds a file
 */
function holdsFile(drop: PatchObject): boolean {
  // No value means no file. Counting one would undo an edit of the user's.
  return String(drop.getvalueof() ?? "") !== "";
}

/**
 * Take back our own steps, and only ours. Undoing our `set` empties
 * `live.drop`, so an undo that leaves a file there took back someone else's
 * step: that one is redone, and ours are left in the history. Undoing our
 * `clear` isn't checked: it leaves the drop empty when the old file is gone.
 * @param drop - The `live.drop`
 * @param count - How many of Live's undo steps to take back
 */
function undoSteps(drop: PatchObject, count: number): void {
  if (count === 0) {
    return;
  }

  const liveSet = LiveAPI.from(livePath.liveSet);

  for (let i = 0; i < count; i++) {
    // With nothing to undo, a redo below would bring back an edit the user
    // had undone.
    if ((liveSet.getProperty("can_undo") as number) <= 0) {
      return;
    }

    const file = heldFile(drop);

    liveSet.call("undo");

    if (file != null && file !== "" && heldFile(drop) === file) {
      liveSet.call("redo");
      maxError("Sample decode left a step in the undo history");

      return;
    }
  }
}

/**
 * @param drop - The `live.drop`
 * @returns The file it holds, "" for none, or null when it can't be read
 */
function heldFile(drop: PatchObject): string | null {
  try {
    return String(drop.getvalueof() ?? "");
  } catch {
    return null;
  }
}
