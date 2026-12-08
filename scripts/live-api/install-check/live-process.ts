// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

/** How long a lookup may take before it counts as failed. */
const LOOKUP_TIMEOUT_MS = 5000;

/** Runs a command and returns what it printed; rejects when it fails. */
export type RunCommand = (
  command: string,
  args: string[],
  options: { timeout: number },
) => Promise<{ stdout: string }>;

/**
 * Whether an Ableton Live process is running. Live only exists on macOS and
 * Windows, so any other platform answers false without looking.
 *
 * @param platform - The OS to look on; defaults to this machine's
 * @param run - Runs the lookup command; replaced in tests
 * @returns True when Live is running
 * @throws When the lookup fails or times out, so the answer is unknown
 */
export async function isLiveRunning(
  platform: NodeJS.Platform = process.platform,
  run: RunCommand = execFileAsync,
): Promise<boolean> {
  if (platform === "darwin") {
    try {
      await run("pgrep", ["-x", "Live"], { timeout: LOOKUP_TIMEOUT_MS });

      return true;
    } catch (error) {
      // pgrep exits 1 when nothing matches; anything else is a real failure
      if ((error as { code?: unknown }).code === 1) {
        return false;
      }

      throw error;
    }
  }

  if (platform === "win32") {
    // Exits 0 either way; with no match it prints an INFO line, not a row.
    const { stdout } = await run(
      "tasklist",
      ["/NH", "/FO", "CSV", "/FI", "IMAGENAME eq Ableton Live*"],
      { timeout: LOOKUP_TIMEOUT_MS },
    );

    return stdout.includes("Ableton Live");
  }

  return false;
}
