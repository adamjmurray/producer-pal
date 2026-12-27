// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const LOOKUP_TIMEOUT_MS = 10_000;
/** The name macOS gives V8's heap in a process's memory map. */
const V8_HEAP_REGION = "App-Specific Tag 16";
const MB_PER_UNIT = { B: 1 / 1024 ** 2, KB: 1 / 1024, MB: 1, GB: 1024 };

/** Live's memory at one moment. */
export interface LiveHeap {
  /** Live's process id: it changes when Live is relaunched */
  pid: number;
  /** V8's heap, shared by every Max device in the Set */
  v8Mb: number;
  /** All of Live's memory */
  liveMb: number;
}

/**
 * Read how much memory the running Live and its V8 heap hold. macOS only.
 *
 * @returns The sizes, or null when Live isn't running or can't be read
 */
export async function readLiveHeap(): Promise<LiveHeap | null> {
  const options = { timeout: LOOKUP_TIMEOUT_MS };

  try {
    const { stdout: pids } = await execFileAsync(
      "pgrep",
      ["-x", "Live"],
      options,
    );
    const pid = Number.parseInt(pids);
    const { stdout } = await execFileAsync(
      "footprint",
      ["-p", String(pid)],
      options,
    );
    const sizes = parseFootprint(stdout);

    return sizes && { pid, ...sizes };
  } catch {
    return null;
  }
}

/**
 * Pick the V8 heap and the total out of what `footprint` prints.
 *
 * @param output - The text `footprint -p <pid>` printed
 * @returns Both sizes in MB, or null when either is missing
 */
export function parseFootprint(output: string): Omit<LiveHeap, "pid"> | null {
  const heapLine = output
    .split("\n")
    .find((line) => line.trimEnd().endsWith(V8_HEAP_REGION));
  // The first column is the memory in use
  const v8Mb = sizeInMb(heapLine?.trim());
  const liveMb = sizeInMb(output.split("Footprint: ")[1]);

  return v8Mb == null || liveMb == null ? null : { v8Mb, liveMb };
}

/**
 * Read the size a piece of text starts with.
 *
 * @param text - Text such as "142 MB ..."
 * @returns The size in MB, or null when the text doesn't start with one
 */
function sizeInMb(text: string | undefined): number | null {
  const match = /^([\d.]+) (B|KB|MB|GB)\b/.exec(text ?? "");

  return match
    ? Number(match[1]) * MB_PER_UNIT[match[2] as keyof typeof MB_PER_UNIT]
    : null;
}
