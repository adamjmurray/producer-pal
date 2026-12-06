#!/usr/bin/env node
// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Build the listener device in max-for-live-device/listener/ from
 * listener.genexpr and listener.js beside it. The built .amxd is gitignored.
 * Nothing installs it yet: it is a work-in-progress (ENABLE_LISTENER), so copy
 * it into the User Library by hand.
 *
 * Usage: npm run listener:build
 */

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildListenerDevice, LISTENER_FILE } from "./listener-device.ts";

const dir = join(
  import.meta.dirname,
  "../../../../max-for-live-device/listener",
);
const built = buildListenerDevice(
  readFileSync(join(dir, "listener.genexpr"), "utf8"),
  readFileSync(join(dir, "listener.js"), "utf8"),
);

writeFileSync(join(dir, LISTENER_FILE), built);
console.log(`${LISTENER_FILE} ${built.length}`);
