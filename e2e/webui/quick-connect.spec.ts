// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { expect, test } from "@playwright/test";
import {
  OPENROUTER_MODELS,
  VERCEL_MODELS,
} from "../../webui/src/lib/constants/models";
import { DEFAULT_MODEL_CONFIGS } from "./model-configs-test-helpers";
import {
  expectNoConsoleOutput,
  quickConnect,
  setupConsoleCapture,
} from "./webui-test-helpers";

const captured = setupConsoleCapture();

// Generate OpenRouter configs from the shared models list (paid models only)
// Free models are excluded due to rate limits - test those manually
const OPENROUTER_CONFIGS = OPENROUTER_MODELS.filter(
  (m) => m.value !== "OTHER" && !m.value.includes(":free"),
).map((m) => ({
  provider: "openrouter",
  providerLabel: "OpenRouter",
  model: m.value,
  modelLabel: m.label,
  envKey: "OPENROUTER_KEY",
}));

const VERCEL_CONFIGS = VERCEL_MODELS.filter((m) => m.value !== "OTHER").map(
  (m) => ({
    provider: "vercel",
    providerLabel: "Vercel",
    model: m.value,
    modelLabel: m.label,
    envKey: "VERCEL_AI_GATEWAY_KEY",
  }),
);

// Provider/model configurations to test
const TEST_CONFIGS = [
  ...DEFAULT_MODEL_CONFIGS,
  ...OPENROUTER_CONFIGS,
  ...VERCEL_CONFIGS,
];

for (const config of TEST_CONFIGS) {
  test.describe(`${config.providerLabel} ${config.modelLabel}`, () => {
    // AI responses can be slow (especially with tool calls), so allow plenty of time
    test.setTimeout(90000);

    test("Quick Connect", async ({ page }) => {
      await quickConnect(page, config);

      // Verify the response indicates a successful connection.
      // AI responses are non-deterministic, so check for a broad set of keywords
      // that typically appear when ppal-connect succeeds, and require only 1 match.
      const pageContent = (await page.textContent("body")) ?? "";
      const lowerContent = pageContent.toLowerCase();

      // Ensure no error messages in the response
      expect(lowerContent).not.toContain("no api key configured");
      expect(lowerContent).not.toContain("failed to initialize");

      const keywords = [
        "connected",
        "live",
        "tempo",
        "track",
        "ableton",
        "bpm",
        "session",
        "producer pal",
      ];
      const matchCount = keywords.filter((kw) =>
        lowerContent.includes(kw),
      ).length;

      expect(
        matchCount,
        `Expected at least 1 of [${keywords.join(", ")}] in response`,
      ).toBeGreaterThanOrEqual(1);

      // Verify no unexpected console output
      expectNoConsoleOutput(captured);

      console.log(
        `Test passed: ${config.providerLabel} ${config.modelLabel} Quick Connect successful`,
      );
    });
  });
}
