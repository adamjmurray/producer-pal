#!/usr/bin/env node
// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Build both plug-in host devices in max-for-live-device/plugin-host/ from
 * their .maxpat templates and wrapper.js beside them. The built .amxd files are
 * gitignored.
 *
 * Usage: npm run plugin-host:build [-- --extract]
 *   --extract  first copy the built devices back into wrapper.js and the
 *              templates, to keep an edit made in Max
 */

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  buildPluginHostDevice,
  type DeviceType,
  extractTemplate,
  extractWrapperCode,
  templateDevice,
} from "./plugin-host-device.ts";

const dir = join(
  import.meta.dirname,
  "../../../max-for-live-device/plugin-host",
);
const devices: { name: string; type: DeviceType }[] = [
  { name: "PPal Plug-in Effect", type: "effect" },
  { name: "PPal Plug-in Instrument", type: "instrument" },
];
const wrapperPath = join(dir, "wrapper.js");

if (process.argv.includes("--extract")) {
  const effect = readFileSync(join(dir, "PPal Plug-in Effect.amxd"));

  writeFileSync(wrapperPath, extractWrapperCode(effect));
  console.log(`extracted ${wrapperPath}`);

  for (const { name } of devices) {
    const built = readFileSync(join(dir, `${name}.amxd`));

    writeFileSync(join(dir, `${name}.maxpat`), extractTemplate(built));
    console.log(`extracted ${name}.maxpat`);
  }
}

const code = readFileSync(wrapperPath, "utf8");

for (const { name, type } of devices) {
  const template = readFileSync(join(dir, `${name}.maxpat`), "utf8");
  const built = buildPluginHostDevice(templateDevice(template, type), code);

  writeFileSync(join(dir, `${name}.amxd`), built);
  console.log(`${name}.amxd ${built.length}`);
}
