// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { configDefaults, defineConfig, mergeConfig } from "vitest/config";
import baseConfig from "../vitest.config.ts";

// The unit test config for Stryker runs, minus tests that scan source text.
// Stryker rewrites mutated files in its sandbox, so those tests fail there, and
// they test no behavior a mutant could change.
export default mergeConfig(
  baseConfig,
  defineConfig({
    test: {
      exclude: [
        ...configDefaults.exclude,
        // Repo hygiene: headers, blank lines, folder sizes, ...
        "src/test/**",
        // Regex-scans src/ for the config keys the server sends.
        "src/live-api-adapter/tests/config-key-parity.test.ts",
        // Runs `git ls-files`, and Stryker's sandbox copy has no git history.
        "scripts/live-api/plugin-host/committed-devices.test.ts",
      ],
    },
  }),
);
