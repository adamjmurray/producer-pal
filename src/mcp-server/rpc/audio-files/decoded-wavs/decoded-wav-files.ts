// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// The temp folder that files are decoded into. Node names each file, Max writes
// it, and Node deletes it. Cleanup failures are ignored: the next sweep tries
// again.

import { randomUUID } from "node:crypto";
import { mkdir, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { type SampleAudioDecode } from "#src/shared/max/contracts/sample-audio-contract.ts";

/** A call attaches its files seconds after it writes them. */
const MAX_AGE_MS = 120_000;

type DecodedKind = SampleAudioDecode["kind"];

// A record, so a kind left out doesn't compile.
const KINDS = Object.keys({
  "encrypted-aiff": true,
  "in-use": true,
  flac: true,
} satisfies Record<DecodedKind, true>) as DecodedKind[];

/**
 * Pick a path for Max to write one decoded file to.
 * @param kind - What is decoded. It starts the name, so a warning can say it
 * @returns An unused absolute path, in a folder that exists
 */
export async function newDecodedWav(kind: DecodedKind): Promise<string> {
  const folder = decodedWavFolder();

  // Without the folder nothing gets written, and attaching reports that.
  await ignoreFailure(mkdir(folder, { recursive: true }));

  return join(folder, `${kind}-${randomUUID()}.wav`);
}

/**
 * @param file - Absolute path
 * @returns Whether it is one Max wrote for Node to delete
 */
export function isDecodedWav(file: string): boolean {
  return dirname(file) === decodedWavFolder();
}

/**
 * @param file - Absolute path
 * @returns What a decoded WAV was made from, or null for any other file
 */
export function decodedKind(file: string): DecodedKind | null {
  if (!isDecodedWav(file)) {
    return null;
  }

  return KINDS.find((kind) => basename(file).startsWith(`${kind}-`)) ?? null;
}

/**
 * Delete the decoded files in a response's list, and leave the user's alone.
 * @param files - Absolute paths
 */
export async function deleteDecodedWavs(files: string[]): Promise<void> {
  await Promise.all(files.filter(isDecodedWav).map(deleteFile));
}

/**
 * Delete what was left by calls that never listed their files. Only by age: the
 * folder is shared with any other Producer Pal on this machine, which may be in
 * the middle of a call.
 */
export async function deleteOldDecodedWavs(): Promise<void> {
  const folder = decodedWavFolder();
  const names = (await ignoreFailure(readdir(folder))) ?? [];

  await Promise.all(
    names.map(async (name) => {
      const file = join(folder, name);
      const stats = await ignoreFailure(stat(file));

      if (stats != null && Date.now() - stats.mtimeMs > MAX_AGE_MS) {
        await deleteFile(file);
      }
    }),
  );
}

/**
 * @returns The folder, which may not exist yet
 */
function decodedWavFolder(): string {
  return join(tmpdir(), "producer-pal-sample-audio");
}

/**
 * @param file - Absolute path
 */
async function deleteFile(file: string): Promise<void> {
  await ignoreFailure(rm(file, { force: true }));
}

/**
 * @param work - A file operation
 * @returns Its result, or undefined when it fails
 */
async function ignoreFailure<T>(work: Promise<T>): Promise<T | undefined> {
  try {
    return await work;
  } catch {
    return undefined;
  }
}
