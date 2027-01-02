#!/usr/bin/env node
// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Build the PPal Analyzer device in max-for-live-device/analyzer/ from
 * analyzer.genexpr and analyzer.js beside it, with the Producer Pal logo from
 * the folder above stored inside. The built .amxd is gitignored;
 * installs copy it into the User Library with the other companion devices.
 *
 * Usage: npm run analyzer:build
 */

import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  ANALYZER_NAME,
  OLD_ANALYZER_NAME,
} from "#src/tools/device/placement/analyzer-device-name.ts";
import {
  ANALYZER_FILE,
  buildAnalyzerDevice,
  LOGO_FILE,
} from "./analyzer-device.ts";

const dir = join(
  import.meta.dirname,
  "../../../../max-for-live-device/analyzer",
);
// The folder's name when the device was the PPal Listener.
const OLD_DIR = join(dir, "../listener");
const built = buildAnalyzerDevice(
  readFileSync(join(dir, "analyzer.genexpr"), "utf8"),
  readFileSync(join(dir, "analyzer.js"), "utf8"),
  readFileSync(join(dir, "..", LOGO_FILE)),
);

// An earlier checkout's builds, gitignored then: nothing else would remove them.
for (const name of [OLD_ANALYZER_NAME, ANALYZER_NAME]) {
  rmSync(join(OLD_DIR, `${name}.amxd`), { force: true });
}

writeFileSync(join(dir, ANALYZER_FILE), built);
console.log(`${ANALYZER_FILE} ${built.length}`);
