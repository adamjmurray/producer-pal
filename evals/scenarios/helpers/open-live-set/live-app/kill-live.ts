// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Killing Live. Killing rather than quitting on purpose: a quit puts up "Save
 * changes?", which a hung Live may not answer, and the harness discards unsaved
 * work anyway.
 */

import { execFile } from "node:child_process";
import { ABLETON_APP } from "../ableton-app.ts";
import { liveImageName } from "../windows/live-windows-ui.ts";
import { sleep } from "#evals/shared/sleep.ts";

/** Live's process name on macOS, whatever its version or edition. */
const ABLETON_PROCESS = "Live";

/** Grace between the polite kill and SIGKILL. */
const FORCE_KILL_WAIT_MS = 15_000;

const EXIT_POLL_MS = 250;
/** How long one process gets to exit after SIGTERM, then after SIGKILL. */
const TERM_WAIT_MS = 10_000;
const KILL_WAIT_MS = 5_000;

/**
 * Kill Live by name, escalating to SIGKILL when it does not go quietly. On
 * macOS this takes down every running Live, not just the one under test.
 */
export async function killLive(): Promise<void> {
  if (process.platform === "win32") {
    // Without /F, taskkill asks Live to quit, which puts up "Save changes?".
    await run("taskkill", ["/F", "/IM", liveImageName(ABLETON_APP)]);

    return;
  }

  await run("killall", [ABLETON_PROCESS]);
  await sleep(FORCE_KILL_WAIT_MS);

  if (await liveIsRunning()) {
    await run("killall", ["-9", ABLETON_PROCESS]);
  }
}

/**
 * Kill one Live process and wait until it is gone. Other Lives keep running.
 *
 * @param pid - The process to kill
 * @throws When it is still there after SIGKILL
 */
export async function killLiveProcess(pid: number): Promise<void> {
  // On Windows both signals end the process at once
  for (const [signal, waitMs] of [
    ["SIGTERM", TERM_WAIT_MS],
    ["SIGKILL", KILL_WAIT_MS],
  ] as const) {
    sendSignal(pid, signal);

    if (await exitsWithin(pid, waitMs)) {
      return;
    }
  }

  throw new Error(`Live (pid ${pid}) is still running after SIGKILL.`);
}

/**
 * Poll until a process is gone or time runs out.
 *
 * @param pid - The process
 * @param waitMs - How long to wait
 * @returns True when it is gone
 */
async function exitsWithin(pid: number, waitMs: number): Promise<boolean> {
  const until = Date.now() + waitMs;

  // Signal 0 only checks that the process exists
  while (sendSignal(pid, 0)) {
    if (Date.now() >= until) {
      return false;
    }

    await sleep(EXIT_POLL_MS);
  }

  return true;
}

/**
 * Signal a process.
 *
 * @param pid - The process
 * @param signal - The signal, or 0 to only check that the process exists
 * @returns False when there is no such process
 */
function sendSignal(pid: number, signal: NodeJS.Signals | 0): boolean {
  try {
    process.kill(pid, signal);

    return true;
  } catch (error) {
    // Any other failure (EPERM) means it exists but can't be signalled
    return (error as NodeJS.ErrnoException).code !== "ESRCH";
  }
}

/**
 * Whether a Live process is still alive.
 * @returns True when `pgrep` found one
 */
async function liveIsRunning(): Promise<boolean> {
  return (await run("pgrep", ["-x", ABLETON_PROCESS])) !== null;
}

/**
 * Run a command, swallowing failures. Every caller here treats "it didn't work"
 * as "there was nothing to do" — Live already gone, or never running.
 *
 * @param command - Executable name
 * @param args - Arguments
 * @returns Trimmed stdout, or null when the command failed
 */
async function run(command: string, args: string[]): Promise<string | null> {
  return await new Promise((resolve) => {
    execFile(command, args, (error, stdout) => {
      resolve(error ? null : stdout.trim());
    });
  });
}
