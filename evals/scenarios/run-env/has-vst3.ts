// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/**
 * Whether a VST3 plug-in file is installed, for scenarios and e2e suites that
 * skip without it. Looks in the system and user VST3 folders of macOS and
 * Windows.
 * @param file - The bundle's file name, e.g. "Serum2.vst3"
 * @returns True when the system or user VST3 folder holds it
 */
export function hasVst3(file: string): boolean {
  // Some vendors (u-he) add "(x64)" to the file name on Windows.
  const names =
    process.platform === "win32"
      ? [file, file.replace(/\.vst3$/, "(x64).vst3")]
      : [file];

  return vst3Folders().some((folder) =>
    names.some((name) => existsSync(join(folder, name))),
  );
}

/**
 * The folders this OS installs VST3 plug-ins in.
 * @returns The system folder, then the user one
 */
function vst3Folders(): string[] {
  if (process.platform === "win32") {
    return [
      join(
        process.env.CommonProgramFiles ?? "C:/Program Files/Common Files",
        "VST3",
      ),
      join(
        process.env.LOCALAPPDATA ?? join(homedir(), "AppData/Local"),
        "Programs/Common/VST3",
      ),
    ];
  }

  return [
    "/Library/Audio/Plug-Ins/VST3",
    join(homedir(), "Library/Audio/Plug-Ins/VST3"),
  ];
}
