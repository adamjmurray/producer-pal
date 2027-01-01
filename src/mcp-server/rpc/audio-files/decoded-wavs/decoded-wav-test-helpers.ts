// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { vi } from "vitest";

/**
 * Point the system temp folder at a test's own, so a test never touches the
 * files of another or of a running device. Undo it with `vi.unstubAllEnvs()`.
 * @param dir - Folder to use
 * @returns Where decoded WAVs go in it; not created
 */
export function stubTempFolder(dir: string): string {
  for (const name of ["TMPDIR", "TEMP", "TMP"]) {
    vi.stubEnv(name, dir);
  }

  return join(dir, "producer-pal-sample-audio");
}

/**
 * Stand in for the WAV Max writes.
 * @param folder - From {@link stubTempFolder}
 * @param name - File name
 * @param contents - File contents
 * @returns Its path
 */
export function writeDecodedWav(
  folder: string,
  name: string,
  contents: string | Buffer = "wav",
): string {
  const file = join(folder, name);

  mkdirSync(folder, { recursive: true });
  writeFileSync(file, contents);

  return file;
}
