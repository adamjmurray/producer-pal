#!/usr/bin/env node
// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Build the MPE adapter device in max-for-live-device/mpe-adapter/ from
 * adapter.js beside it. The built .amxd is gitignored.
 * `npm run install:plugin-host` copies it into the User Library with the other
 * companion devices.
 *
 * Usage: npm run mpe-adapter:build
 */

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  buildMpeAdapterDevice,
  MPE_ADAPTER_FILE,
} from "./mpe-adapter-device.ts";

const dir = join(
  import.meta.dirname,
  "../../../../max-for-live-device/mpe-adapter",
);
const built = buildMpeAdapterDevice(
  readFileSync(join(dir, "adapter.js"), "utf8"),
);

writeFileSync(join(dir, MPE_ADAPTER_FILE), built);
console.log(`${MPE_ADAPTER_FILE} ${built.length}`);
