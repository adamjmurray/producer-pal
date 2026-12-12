// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Inlines the companion devices (plug-in host wrappers, MPE adapter) into the
// Node bundles, so the device and the portal can install them with no repo to
// read from.
//
// It replaces src/portal/setup/plugin-host/embedded-plugin-host-wrappers.ts,
// whose checked-in body reads the same files off disk for tests and the dev
// installer.

import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  pluginHostSourcePaths,
  readPluginHostSource,
} from "../src/portal/setup/plugin-host/plugin-host-source.ts";

const rootDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const embeddedModule = join(
  rootDir,
  "src/portal/setup/plugin-host/embedded-plugin-host-wrappers.ts",
);

/**
 * Build the companion device embedding plugin.
 *
 * @returns A rolldown plugin
 */
export function embedPluginHost() {
  return {
    name: "embed-plugin-host",
    buildStart() {
      if (!existsSync(embeddedModule)) {
        throw new Error(
          `embed-plugin-host: ${embeddedModule} no longer exists. Update ` +
            "config/rolldown-plugin-embed-plugin-host.mjs to match the rename.",
        );
      }

      for (const path of pluginHostSourcePaths(rootDir)) {
        this.addWatchFile(path);
      }
    },
    load(id) {
      if (id !== embeddedModule) {
        return;
      }

      return `export const EMBEDDED_PLUGIN_HOST_WRAPPERS = ${JSON.stringify(readPluginHostSource(rootDir), null, 2)};\n`;
    },
  };
}
