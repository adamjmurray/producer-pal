// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type SampleAudioDecode } from "#src/shared/max/contracts/sample-audio-contract.ts";

/** Scripting name of the device's `buffer~` that files are decoded into. */
export const SAMPLE_DECODE_BUFFER = "sample-decode-buffer";

/** The name of that `buffer~`'s audio. */
export const SAMPLE_DECODE_BUFFER_NAME = "ppal-sample-decode";

/** An object in the device's patch. */
export interface PatchObject {
  message: (name: string, ...args: unknown[]) => void;
  getvalueof: () => string | string[] | null | undefined;
}

// Max's own Buffer, a view of a `buffer~`. Not Node's.
declare const Buffer: new (name: string) => { framecount: () => number };

/**
 * @returns The `buffer~` files are decoded into. A Set can hold an older
 * device, whose patch has none.
 */
export function sampleDecodeBuffer(): PatchObject | null | undefined {
  return patchObject(SAMPLE_DECODE_BUFFER);
}

/**
 * @param name - Scripting name
 * @returns The object in the device's patch, if it has one
 */
export function patchObject(name: string): PatchObject | null | undefined {
  const { patcher } = globalThis as {
    patcher?: { getnamed?: (name: string) => PatchObject | null | undefined };
  };

  return patcher?.getnamed?.(name);
}

/**
 * @param buffer - The `buffer~` to shrink to one sample
 */
export function emptyBuffer(buffer: PatchObject): void {
  buffer.message("sizeinsamps", 1);
}

/**
 * Write the audio as a WAV, unless the load failed and left the buffer empty.
 * @param buffer - The `buffer~`, emptied before the load
 * @param decode - Where to write the WAV, and its sample format
 * @param decode.tempFile - Absolute path
 * @param decode.sampleType - What `buffer~` calls the format
 * @returns Whether there was audio to write
 */
export function writeBuffer(
  buffer: PatchObject,
  { tempFile, sampleType }: SampleAudioDecode,
): boolean {
  if (!bufferHasAudio()) {
    return false;
  }

  buffer.message("samptype", sampleType);
  buffer.message("writewave", tempFile);

  return true;
}

/**
 * @returns Whether a load put audio in the `buffer~`, emptied before it
 */
export function bufferHasAudio(): boolean {
  return new Buffer(SAMPLE_DECODE_BUFFER_NAME).framecount() > 1;
}
