// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { readVersion } from "./windows/read-version.ts";
import { windowsLiveVersion } from "./windows/live-windows-ui.ts";

/**
 * The major version of a Live app, read from its bundle.
 *
 * @param app - App name (like "Ableton Live 12 Suite"), or an absolute bundle or .exe path
 * @param platform - The OS to read it on (defaults to this one)
 * @returns The major version, or null when it can't be read
 */
export function liveAppMajorVersion(
  app: string,
  platform: NodeJS.Platform = process.platform,
): number | null {
  const version = liveAppVersion(app, platform);

  return version == null ? null : Number.parseInt(version);
}

/**
 * The version of a Live app, read from its bundle.
 *
 * @param app - App name (like "Ableton Live 12 Suite"), or an absolute bundle or .exe path
 * @param platform - The OS to read it on (defaults to this one)
 * @returns The version without a beta suffix, like "12.3.8", or null when it can't be read
 */
export function liveAppVersion(
  app: string,
  platform: NodeJS.Platform = process.platform,
): string | null {
  if (platform === "win32") {
    return windowsLiveVersion(app);
  }

  const bundle = app.startsWith("/") ? app : `/Applications/${app}.app`;

  // Reads like "13.0b25 (2026-11-03_a87e6d71e7)".
  return readVersion("/usr/bin/plutil", [
    "-extract",
    "CFBundleShortVersionString",
    "raw",
    "-o",
    "-",
    `${bundle}/Contents/Info.plist`,
  ]);
}
