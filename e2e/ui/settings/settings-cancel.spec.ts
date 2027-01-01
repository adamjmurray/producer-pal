// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Closing Settings without saving changes nothing, even when this browser's
// saved small model mode differs from the device's.

import { expect, test } from "@playwright/test";
import {
  expectNoConsoleOutput,
  installStubs,
  setupConsoleCapture,
} from "../ui-test-helpers";
import { openSettings, recordConfigWrites } from "./settings-test-helpers";

const captured = setupConsoleCapture();

test("closing Settings keeps the device's small model mode", async ({
  page,
}) => {
  await installStubs(page);
  await page.addInitScript(() => {
    localStorage.setItem("producer_pal_small_model_mode", "false");
  });

  const configWrites = await recordConfigWrites(page, {
    smallModelMode: true,
    liveApiEnabled: false,
    liveApiForcedOn: false,
    notation: "barbeat",
  });

  await page.goto("/chat-ui.html");
  // "large model" shows until the device answers.
  await expect(page.getByText("small model")).toBeVisible();

  await openSettings(page);
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.getByRole("button", { name: "Presets" })).toBeHidden();

  await expect(page.getByText("small model")).toBeVisible();
  expect(configWrites).toStrictEqual([]);
  expectNoConsoleOutput(captured);
});
