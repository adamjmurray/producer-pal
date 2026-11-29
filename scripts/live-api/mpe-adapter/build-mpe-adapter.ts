#!/usr/bin/env node
// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Rebuild the MPE adapter device in max-for-live-device/mpe-adapter/ from
 * adapter.js beside it.
 *
 * Usage: npm run mpe-adapter:build [-- --install]
 *   --install  also copy it into the User Library's Max MIDI Effect folder
 */

import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { resolveInstallLibraryOrExit } from "../install/helpers/install-library.ts";
import {
  buildMpeAdapterDevice,
  MPE_ADAPTER_FILE,
} from "./mpe-adapter-device.ts";

const dir = join(
  import.meta.dirname,
  "../../../max-for-live-device/mpe-adapter",
);
const path = join(dir, MPE_ADAPTER_FILE);
const built = buildMpeAdapterDevice(
  readFileSync(join(dir, "adapter.js"), "utf8"),
);

writeFileSync(path, built);
console.log(`${MPE_ADAPTER_FILE} ${built.length}`);

if (process.argv.includes("--install")) {
  const library = await resolveInstallLibraryOrExit();
  const installed = join(
    library.path,
    "Presets/MIDI Effects/Max MIDI Effect",
    MPE_ADAPTER_FILE,
  );

  copyFileSync(path, installed);
  console.log(`installed ${installed}`);
}
