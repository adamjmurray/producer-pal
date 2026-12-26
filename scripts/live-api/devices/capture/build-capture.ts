#!/usr/bin/env node
// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  buildCaptureDevice,
  CAPTURE_FILE,
  CAPTURE_DIR,
} from "./capture-device.ts";

const built = buildCaptureDevice();

writeFileSync(join(CAPTURE_DIR, CAPTURE_FILE), built);
console.log(`${CAPTURE_FILE} ${built.length}`);
