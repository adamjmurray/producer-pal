// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { livePath } from "#src/shared/live-api-path-builders.ts";
import { type SampleAudioDecode } from "#src/shared/max/contracts/sample-audio-contract.ts";
import { maxError } from "#src/shared/max/v8-max-console.ts";
import {
  bufferHasAudio,
  emptyBuffer,
  type PatchObject,
  patchObject,
  sampleDecodeBuffer,
  writeBuffer,
} from "./sample-decode-buffer.ts";

/** Scripting name of the device's `live.drop`, which has Live read a file. */
export const SAMPLE_DECODER = "sample-decoder";

/**
 * Have Live read a file only it can open, one of Ableton's encrypted AIFFs or
 * one it has locked, and Max write it as a WAV. It all finishes inside this
 * call: `live.drop` loads the `buffer~` through the patch, and the WAV is
 * written before `writewave` returns.
 * @param sourceFile - Absolute path of the file
 * @param decode - Where to write the WAV, and its sample format
 * @returns Whether Live decoded it
 */
export function decodeWithLive(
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
 * `live.drop` is a Live parameter, so a `set` that takes adds a step to the
 * user's undo history. Undoing it before this returns leaves the history as it
 * was.
 * @param drop - The `live.drop`
 * @param buffer - The `buffer~` it loads
 * @param sourceFile - Absolute path of the file
 * @param decode - Where to write the WAV, and its sample format
 * @returns Whether Live decoded it
 */
function decodeThenUndo(
  drop: PatchObject,
  buffer: PatchObject,
  sourceFile: string,
  decode: SampleAudioDecode,
): boolean {
  let addedStep = false;

  try {
    const before = heldFile(drop);

    // `buffer~` keeps its old audio when a load fails, so drop that first.
    emptyBuffer(buffer);

    // The patch sends `buffer~` its `replace`. Never send one from here: with
    // no file name it opens a dialog that blocks all of Max.
    drop.message("set", sourceFile);
    addedStep = tookFile(drop, before);

    return writeBuffer(buffer, decode);
  } finally {
    try {
      if (addedStep) {
        undoStep();
      }
    } finally {
      emptyBuffer(buffer);
    }
  }
}

/**
 * Whether the `set` added an undo step. A missing file adds none, loads no
 * audio and leaves the drop's value as it was. The value alone can't say: the
 * drop may already show this file, since on Windows it keeps showing a file
 * whose `set` was undone. When neither sign is there, nothing is undone: a step
 * left behind costs less than an edit of the user's taken back.
 * @param drop - The `live.drop`
 * @param before - What it held before the `set`, or null when unknown
 * @returns Whether there is a step of ours to undo
 */
function tookFile(drop: PatchObject, before: string | null): boolean {
  if (bufferHasAudio()) {
    return true;
  }

  const after = heldFile(drop);

  return before != null && after != null && after !== before;
}

/**
 * Take back our `set`, unless Live has nothing to undo.
 */
function undoStep(): void {
  const liveSet = LiveAPI.from(livePath.liveSet);

  // With nothing to undo, the step isn't there to take back.
  if ((liveSet.getProperty("can_undo") as number) <= 0) {
    return;
  }

  liveSet.call("undo");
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
