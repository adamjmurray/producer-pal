// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Opened from a phone, the device refuses changes to its own settings. Small
// model mode and notation become this browser's own; Direct Live API is
// read-only.

import { expect, type Page, test } from "@playwright/test";
import {
  expectNoConsoleOutput,
  installStubs,
  setupConsoleCapture,
} from "../ui-test-helpers";
import { openSettings, recordConfigWrites } from "./settings-test-helpers";

const captured = setupConsoleCapture();

const PHONE_PAGE = "http://192.168.1.20:3350/chat-ui.html";

test.describe("Settings on another device", () => {
  test("keeps device settings in this browser and never writes the device", async ({
    page,
  }) => {
    await installStubs(page);

    const configWrites = await recordConfigWrites(page, {
      smallModelMode: true,
      liveApiEnabled: true,
      liveApiForcedOn: false,
      notation: "stark",
    });

    await page.goto(PHONE_PAGE);
    await openSettings(page);

    // Starts from the device's values.
    const smallModel = page.getByLabel("Small model mode");

    await expect(smallModel).toBeChecked();
    await expect(page.getByText("This browser only")).toBeVisible();
    await smallModel.uncheck();

    await page.getByRole("button", { name: "Tools", exact: true }).click();
    await expect(page.getByLabel("Live API")).toBeDisabled();
    await expect(page.getByLabel("Live API")).toBeChecked();
    await expect(page.getByLabel(/Send sample audio/)).toBeDisabled();
    await expect(page.getByText("Change on Live's computer")).toHaveCount(2);
    await expect(page.getByTestId("notation-select")).toHaveValue("stark");
    await expect(page.getByText("This browser only")).toBeVisible();
    await page.getByTestId("notation-select").selectOption("midi-json");

    await save(page);

    // Survives a reload, though the device still says otherwise.
    await page.reload();
    await openSettings(page);
    await page.getByRole("button", { name: "Connection", exact: true }).click();
    await expect(page.getByLabel("Small model mode")).not.toBeChecked();
    await page.getByRole("button", { name: "Tools", exact: true }).click();
    await expect(page.getByTestId("notation-select")).toHaveValue("midi-json");
    await save(page);

    expect(configWrites).toStrictEqual([]);
    expectNoConsoleOutput(captured);
  });
});

/**
 * Save Settings and wait for the modal to close.
 * @param page - Playwright page
 */
async function save(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Presets" })).toBeHidden();
}
