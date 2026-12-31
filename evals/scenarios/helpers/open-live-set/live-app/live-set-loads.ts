// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Counts the Sets the running Live has loaded. The count is kept in a file,
 * since every test file runs in its own process, and belongs to one Live
 * process: a new pid starts over.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { livePid } from "./live-pid.ts";
import { errorMessage } from "#src/shared/error-message.ts";

/** How many Sets one Live process has loaded. */
export interface LiveSetLoads {
  pid: number;
  loads: number;
}

let warned = false;

/**
 * Add one load to the running Live's count. Never throws: an open must not fail
 * over this.
 */
export async function countLiveSetLoad(): Promise<void> {
  try {
    const pid = await livePid();

    if (pid == null) {
      warnOnce("the running Live wasn't found");

      return;
    }

    const saved = readLiveSetLoads();
    const loadsBefore = saved?.pid === pid ? saved.loads : 0;
    const counted: LiveSetLoads = { pid, loads: loadsBefore + 1 };

    writeFileSync(countFile(), JSON.stringify(counted));
  } catch (error) {
    warnOnce(errorMessage(error));
  }
}

/**
 * Read the saved count. It is for the last Live counted, which may have quit.
 *
 * @returns The count, or null when the file is missing or corrupt
 */
export function readLiveSetLoads(): LiveSetLoads | null {
  try {
    const saved = JSON.parse(
      readFileSync(countFile(), "utf8"),
    ) as LiveSetLoads | null;

    return Number.isInteger(saved?.pid) && Number.isInteger(saved?.loads)
      ? saved
      : null;
  } catch {
    return null;
  }
}

/** @returns The count file's path */
function countFile(): string {
  return join(tmpdir(), "producer-pal-live-set-loads.json");
}

/**
 * Say, once per process, that loads aren't being counted: without a count, e2e
 * runs never restart Live.
 *
 * @param reason - What went wrong
 */
function warnOnce(reason: string): void {
  if (!warned) {
    warned = true;
    console.warn(`Could not count this Live Set load: ${reason}`);
  }
}
