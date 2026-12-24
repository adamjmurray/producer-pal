#!/usr/bin/env node
// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Copy the companion devices (plug-in host wrappers, MPE adapter) into the
 * Ableton User Library, replacing any that differ. Reads the repo files,
 * whatever the build flags.
 *
 * Usage: npm run install:plugin-host
 *
 * A Set that's already open keeps the old device until it's reopened.
 */

import { join } from "node:path";
import { installPluginHostWrappers } from "#src/portal/setup/plugin-host/plugin-host-install.ts";
import { readPluginHostSource } from "#src/portal/setup/plugin-host/plugin-host-source.ts";
import { resolveInstallLibraryOrExit } from "./helpers/install-library.ts";
import { runInstallReport } from "./run-install-report.ts";
import { describePluginHostInstall } from "./plugin-host-report.ts";

const rootDir = join(import.meta.dirname, "../../..");

await runInstallReport(async () => {
  const library = await resolveInstallLibraryOrExit();

  return describePluginHostInstall(
    installPluginHostWrappers(library.path, readPluginHostSource(rootDir)),
  );
});
