// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Evals switch this on (POST /config `scratchConfig`) so a model never reads or
// writes the user's own memory, context or skills. It lives only as long as
// this process: a device restart goes back to the real folder.
let scratchDir: string | null = null;

/**
 * @returns The scratch config folder in use, or null for the real one
 */
export function scratchConfigDir(): string | null {
  return scratchDir;
}

/**
 * Start a fresh, empty scratch config folder, or go back to the real one. The
 * previous scratch folder is deleted either way.
 *
 * @param on - True for a new empty folder, false for the real one
 */
export function setScratchConfigDir(on: boolean): void {
  if (scratchDir != null) {
    rmSync(scratchDir, { recursive: true, force: true });
  }

  scratchDir = on ? mkdtempSync(join(tmpdir(), "producer-pal-scratch-")) : null;
}
