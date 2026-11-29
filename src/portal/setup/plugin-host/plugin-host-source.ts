// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  PLUGIN_HOST_WRAPPERS,
  type PluginHostSource,
} from "./plugin-host-wrappers.ts";

// Imported by config/rolldown-plugin-embed-plugin-host.mjs too, so this file
// and plugin-host-wrappers.ts must stay free of `#src` imports.

/**
 * Where each companion device's source file lives in the repo.
 *
 * @param rootDir - The repo root
 * @returns Absolute paths, one per device
 */
export function pluginHostSourcePaths(rootDir: string): string[] {
  return PLUGIN_HOST_WRAPPERS.map((device) => sourcePath(rootDir, device));
}

/**
 * Read the companion devices out of the repo. Repo checkouts only: a bundled
 * build has the files embedded instead.
 *
 * @param rootDir - The repo root
 * @returns Their bytes as base64, by file name
 */
export function readPluginHostSource(rootDir: string): PluginHostSource {
  return Object.fromEntries(
    PLUGIN_HOST_WRAPPERS.map((device) => [
      device.fileName,
      readFileSync(sourcePath(rootDir, device)).toString("base64"),
    ]),
  );
}

function sourcePath(
  rootDir: string,
  { repoDir, fileName }: (typeof PLUGIN_HOST_WRAPPERS)[number],
): string {
  return join(rootDir, "max-for-live-device", repoDir, fileName);
}
