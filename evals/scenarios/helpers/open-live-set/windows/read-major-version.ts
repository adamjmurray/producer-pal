// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { execFileSync } from "node:child_process";

/**
 * Run a command that prints a Live version ("13.0b25 ...") and return its
 * major number.
 *
 * @param command - The program to run
 * @param args - Its arguments
 * @returns The major version, or null when it can't be read
 */
export function readMajorVersion(
  command: string,
  args: string[],
): number | null {
  try {
    const version = execFileSync(command, args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    const major = /^\d+/.exec(version.trim())?.[0];

    return major == null ? null : Number(major);
  } catch {
    return null;
  }
}
