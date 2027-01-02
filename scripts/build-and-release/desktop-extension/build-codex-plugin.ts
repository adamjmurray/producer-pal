#!/usr/bin/env node
// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { CODEX_ZIP_FILENAME, writeCodexPluginZip } from "./codex-plugin-zip.ts";

const downloads = join(import.meta.dirname, "../../../docs/public/downloads");
const archive = join(downloads, CODEX_ZIP_FILENAME);

mkdirSync(downloads, { recursive: true });
writeCodexPluginZip(archive, "producer-pal@latest");
console.log(`Generated ${archive}`);
