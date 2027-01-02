// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { livePath } from "#src/shared/live-api-path-builders.ts";
import { type SampleAudioDecode } from "#src/shared/max/contracts/sample-audio-contract.ts";
import { maxError } from "#src/shared/max/v8-max-console.ts";

/** Scripting name of the device's `live.drop`, which decrypts a file. */
export const SAMPLE_DECODER = "sample-decoder";

/** Scripting name of the `buffer~` that `live.drop` loads the audio into. */
export const SAMPLE_DECODE_BUFFER = "sample-decode-buffer";

/** The name of that `buffer~`'s audio. */
export const SAMPLE_DECODE_BUFFER_NAME = "ppal-sample-decode";

/** An object in the device's patch. */
interface MaxObject {
  message: (name: string, ...args: unknown[]) => void;
  getvalueof: () => string | string[] | null | undefined;
}

// Max's own Buffer, a view of a `buffer~`. Not Node's.
declare const Buffer: new (name: string) => { framecount: () => number };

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
  const buffer = patchObject(SAMPLE_DECODE_BUFFER);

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
 * @param decode.tempFile - Absolute path
 * @param decode.sampleType - What `buffer~` calls the format
 * @returns Whether Live decoded it
 */
function decodeThenUndo(
  drop: MaxObject,
  buffer: MaxObject,
  sourceFile: string,
  { tempFile, sampleType }: SampleAudioDecode,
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

    if (new Buffer(SAMPLE_DECODE_BUFFER_NAME).framecount() <= 1) {
      return false;
    }

    buffer.message("samptype", sampleType);
    buffer.message("writewave", tempFile);

    return true;
  } finally {
    try {
      undoSteps(drop, steps);
    } finally {
      emptyBuffer(buffer);
    }
  }
}

/**
 * @param name - Scripting name
 * @returns The object in the device's patch, if it has one
 */
function patchObject(name: string): MaxObject | null | undefined {
  const { patcher } = globalThis as {
    patcher?: { getnamed?: (name: string) => MaxObject | null | undefined };
  };

  return patcher?.getnamed?.(name);
}

/**
 * @param drop - The `live.drop`
 * @returns Whether it holds a file
 */
function holdsFile(drop: MaxObject): boolean {
  // No value means no file. Counting one would undo an edit of the user's.
  return String(drop.getvalueof() ?? "") !== "";
}

/**
 * @param buffer - The `buffer~` to shrink to one sample
 */
function emptyBuffer(buffer: MaxObject): void {
  buffer.message("sizeinsamps", 1);
}

/**
 * Take back our own steps, and only ours. Undoing our `set` empties
 * `live.drop`, so an undo that leaves a file there took back someone else's
 * step: that one is redone, and ours are left in the history. Undoing our
 * `clear` isn't checked: it leaves the drop empty when the old file is gone.
 * @param drop - The `live.drop`
 * @param count - How many of Live's undo steps to take back
 */
function undoSteps(drop: MaxObject, count: number): void {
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
function heldFile(drop: MaxObject): string | null {
  try {
    return String(drop.getvalueof() ?? "");
  } catch {
    return null;
  }
}
