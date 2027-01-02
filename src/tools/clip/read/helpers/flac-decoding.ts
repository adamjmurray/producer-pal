// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type SampleAudioDecode } from "#src/shared/max/contracts/sample-audio-contract.ts";
import { maxError } from "#src/shared/max/v8-max-console.ts";
import {
  emptyBuffer,
  sampleDecodeBuffer,
  writeBuffer,
} from "./sample-decode-buffer.ts";

/**
 * Have Max read a FLAC and write it as a WAV. `buffer~` reads FLAC by itself,
 * so nothing in the Set changes and there is no undo step to take back. It all
 * finishes inside this call.
 * @param sourceFile - Absolute path of the FLAC
 * @param decode - Where to write the WAV, and its sample format
 * @returns Whether Max decoded it
 */
export function decodeFlac(
  sourceFile: string,
  decode: SampleAudioDecode,
): boolean {
  const buffer = sampleDecodeBuffer();

  // A `replace` with no file name opens a dialog that blocks all of Max.
  if (buffer == null || sourceFile === "") {
    return false;
  }

  try {
    try {
      // `buffer~` keeps its old audio when a load fails, so drop that first.
      emptyBuffer(buffer);
      buffer.message("replace", sourceFile);

      return writeBuffer(buffer, decode);
    } finally {
      emptyBuffer(buffer);
    }
  } catch (error) {
    maxError(`Could not decode ${sourceFile}: ${String(error)}`);

    return false;
  }
}
