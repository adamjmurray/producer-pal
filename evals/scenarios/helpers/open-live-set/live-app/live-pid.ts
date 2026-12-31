// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { execFile } from "node:child_process";
import { ABLETON_APP } from "../ableton-app.ts";
import { windowsLivePid } from "../windows/live-windows-ui.ts";

const LOOKUP_TIMEOUT_MS = 10_000;

/**
 * Find the running Live the harness drives. Matches the app's path, not just
 * the process name: on macOS every version and edition runs as "Live".
 *
 * @param app - App name, or an absolute bundle or .exe path
 * @returns Its process id, or null when it isn't running or can't be found
 */
export async function livePid(
  app: string = ABLETON_APP,
): Promise<number | null> {
  if (process.platform === "win32") {
    return await windowsLivePid(app);
  }

  const processes = await listProcesses();
  const bundle = app.replace(/(?:\.app)?\/*$/i, ".app").toLowerCase();
  const executable = `${bundle}/contents/macos/live`;

  for (const line of processes.split("\n")) {
    const [, pid, path = ""] = /^\s*(\d+)\s+(.*)$/.exec(line) ?? [];
    const running = path.trimEnd().toLowerCase();

    if (
      bundle.startsWith("/")
        ? running === executable
        : running.endsWith(`/${executable}`)
    ) {
      return Number(pid);
    }
  }

  return null;
}

/**
 * List every process on macOS.
 * @returns One "pid path" line per process, or "" when `ps` failed
 */
async function listProcesses(): Promise<string> {
  return await new Promise((resolve) => {
    execFile(
      "ps",
      ["-axww", "-o", "pid=,comm="],
      { timeout: LOOKUP_TIMEOUT_MS, maxBuffer: 16 * 1024 ** 2 },
      (error, stdout) => resolve(error ? "" : stdout),
    );
  });
}
