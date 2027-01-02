#!/usr/bin/env node
// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Build the PPal Analyzer device in max-for-live-device/listener/ from
 * listener.genexpr and listener.js beside it, with the Producer Pal logo from
 * the folder above stored inside. The built .amxd is gitignored;
 * installs copy it into the User Library with the other companion devices.
 *
 * Usage: npm run listener:build
 */

import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { OLD_ANALYZER_NAME } from "#src/tools/device/placement/analyzer-device-name.ts";
import {
  buildListenerDevice,
  LISTENER_FILE,
  LOGO_FILE,
} from "./listener-device.ts";

const dir = join(
  import.meta.dirname,
  "../../../../max-for-live-device/listener",
);
const built = buildListenerDevice(
  readFileSync(join(dir, "listener.genexpr"), "utf8"),
  readFileSync(join(dir, "listener.js"), "utf8"),
  readFileSync(join(dir, "..", LOGO_FILE)),
);

// An earlier checkout's build, gitignored: nothing else would remove it.
rmSync(join(dir, `${OLD_ANALYZER_NAME}.amxd`), { force: true });
writeFileSync(join(dir, LISTENER_FILE), built);
console.log(`${LISTENER_FILE} ${built.length}`);
