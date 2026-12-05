// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/**
 * Whether a VST3 plug-in file is installed, for scenarios and e2e suites that
 * skip without it. Looks in the macOS folders only.
 * @param file - The bundle's file name, e.g. "Serum2.vst3"
 * @returns True when the system or user VST3 folder holds it
 */
export function hasVst3(file: string): boolean {
  return [
    "/Library/Audio/Plug-Ins/VST3",
    join(homedir(), "Library/Audio/Plug-Ins/VST3"),
  ].some((folder) => existsSync(join(folder, file)));
}
