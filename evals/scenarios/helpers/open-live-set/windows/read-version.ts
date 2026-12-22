// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { execFileSync } from "node:child_process";

/**
 * Run a command that prints a Live version ("12.3.8 (2026-...)") and return its
 * number, without a beta suffix.
 *
 * @param command - The program to run
 * @param args - Its arguments
 * @returns The version, like "12.3.8", or null when it can't be read
 */
export function readVersion(command: string, args: string[]): string | null {
  try {
    const version = execFileSync(command, args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });

    return /^\d+(?:\.\d+)*/.exec(version.trim())?.[0] ?? null;
  } catch {
    return null;
  }
}
