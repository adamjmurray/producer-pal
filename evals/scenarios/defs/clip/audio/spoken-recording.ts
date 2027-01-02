// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { execFile } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

/**
 * Record a spoken phrase to a WAV with macOS's `say`. Made at run time so the
 * words are certain, and in the temp folder because the model sees the path:
 * neither it nor the file name may hint at the words.
 *
 * @param phrase - What the recording says
 * @returns Absolute path of the WAV
 */
export async function spokenRecording(phrase: string): Promise<string> {
  if (process.platform !== "darwin") {
    throw new Error(
      "this scenario records speech with `say`, so it needs macOS",
    );
  }

  const folder = join(tmpdir(), "eval-recordings");
  const file = join(folder, "take-1.wav");

  await mkdir(folder, { recursive: true });
  // With a voice that isn't installed, `say` uses the system's own.
  await execFileAsync("say", [
    "-v",
    "Samantha",
    "-o",
    file,
    "--data-format=LEI16@22050",
    phrase,
  ]);

  return file;
}
