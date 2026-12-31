// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const __dirname = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "#src": join(__dirname, "../src"),
      "#evals": join(__dirname, "../evals"),
    },
  },
  test: {
    globals: true,
    environment: "node",
    include: ["e2e/mcp/**/*.test.ts"],
    // Before any test: what Live will load must match this checkout.
    globalSetup: [
      join(__dirname, "../scripts/live-api/install-check/install-check.ts"),
      join(__dirname, "../evals/shared/e2e-setup/live-heap-report.ts"),
    ],
    // Deliberately NOT the main setup file - don't want the Live API mocks.
    // This one only swaps in a sane fetch dispatcher; see the file for why.
    setupFiles: [
      join(__dirname, "../evals/shared/install-fetch-dispatcher.ts"),
      join(__dirname, "../evals/shared/e2e-setup/log-e2e-retries.ts"),
      join(__dirname, "../evals/shared/e2e-setup/record-live-heap.ts"),
    ],
    clearMocks: true,
    restoreMocks: true,
    testTimeout: 30000, // Longer timeout for MCP connections
    // One retry covers a dropped MCP connection (device restarted mid-test).
    // log-e2e-retries.ts prints every pass that needed it. Tests sharing one
    // Live Set (setupMcpTestContext's `once`) fail the retry on purpose: it
    // would start from the failed attempt's leftovers.
    retry: 1,
    // beforeAll opens Ableton and waits for the Set to serve MCP. Has to clear
    // open-live-set.ts's own stop+start budget, plus open-e2e-live-set.ts's
    // Live restart, so their errors win over a bare hook timeout, which says
    // nothing about what Live was doing.
    hookTimeout: 120000,
    // Run test files sequentially - they share a single Ableton instance
    fileParallelism: false,
    // No coverage thresholds - e2e tests are optional
  },
});
