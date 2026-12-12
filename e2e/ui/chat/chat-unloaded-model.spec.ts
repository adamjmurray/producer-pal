// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// LM Studio and Unsloth refuse a chat with a model that isn't loaded. The chat
// explains how to fix it, whichever way the request reached the server: LM
// Studio directly or through the /local-ai relay, Unsloth through the local
// model proxy or the relay. Both pass the server's error through unchanged.

import { expect, type Page, type Route, test } from "@playwright/test";
import { installStubs, sendChatMessage } from "../ui-test-helpers";

const PHONE_PAGE = "http://192.168.1.20:3350";
const LM_STUDIO = "http://localhost:1234";
const UNSLOTH = "http://localhost:8888";

const LM_STUDIO_ERROR =
  "No models loaded. Please load a model in the developer page or use the " +
  "'lms load' command.";
const UNSLOTH_ERROR =
  "No model loaded. Call POST /inference/load first. Or enable Model " +
  "auto-switch (Settings > API) to load a requested model automatically.";

const LM_STUDIO_FIX =
  "Load it in Bionic / LM Studio, or turn on Just-in-time model loading " +
  "under Settings → Local Model API";
const UNSLOTH_FIX =
  "Load it in Unsloth Desktop, or turn on Model auto-switch under Settings → " +
  "API & Deploy";

test.describe("chatting with a model that isn't loaded", () => {
  test("LM Studio, called directly", async ({ page }) => {
    await installStubs(page);
    await routeServer(page, LM_STUDIO, LM_STUDIO_ERROR);
    await openChat(page, "lmstudio", LM_STUDIO, "/chat-ui.html");
    await sendChatMessage(page, "hello");

    await expectFix(page, LM_STUDIO_FIX);
  });

  test("LM Studio, through the relay", async ({ page }) => {
    await installStubs(page);
    await routeServer(page, `${PHONE_PAGE}/local-ai/lmstudio`, LM_STUDIO_ERROR);
    await openChat(page, "lmstudio", LM_STUDIO, `${PHONE_PAGE}/chat-ui.html`);
    await sendChatMessage(page, "hello");

    await expectFix(page, LM_STUDIO_FIX);
  });

  test("Unsloth, through the local model proxy", async ({ page }) => {
    await installStubs(page);

    const proxied: string[] = [];

    await page.route("**/local-model-proxy", async (route) => {
      const target = route.request().headers()["x-local-model-url"] ?? "";

      proxied.push(target);
      await answer(route, target.endsWith("/chat/completions"), UNSLOTH_ERROR);
    });
    await openChat(page, "unsloth", UNSLOTH, "/chat-ui.html");
    await sendChatMessage(page, "hello");

    await expectFix(page, UNSLOTH_FIX);
    expect(proxied).toContain(`${UNSLOTH}/v1/chat/completions`);
  });

  test("Unsloth, through the relay", async ({ page }) => {
    await installStubs(page);
    await routeServer(page, `${PHONE_PAGE}/local-ai/unsloth`, UNSLOTH_ERROR);
    await openChat(page, "unsloth", UNSLOTH, `${PHONE_PAGE}/chat-ui.html`);
    await sendChatMessage(page, "hello");

    await expectFix(page, UNSLOTH_FIX);
  });

  test("shows any other server error as it is", async ({ page }) => {
    await installStubs(page);
    await routeServer(page, LM_STUDIO, "Model crashed");
    await openChat(page, "lmstudio", LM_STUDIO, "/chat-ui.html");
    await sendChatMessage(page, "hello");

    await expect(page.getByText("Error: Model crashed")).toBeVisible();
    await expect(page.getByText("The model isn't loaded")).toHaveCount(0);
  });
});

/**
 * Point the chat at a local provider and load it.
 * @param page - Playwright page
 * @param provider - "lmstudio" or "unsloth"
 * @param baseUrl - The provider's URL setting
 * @param url - Where the chat page is opened
 */
async function openChat(
  page: Page,
  provider: string,
  baseUrl: string,
  url: string,
): Promise<void> {
  await page.addInitScript(
    ([name, root]) => {
      localStorage.setItem("producer_pal_current_provider", name as string);
      localStorage.setItem(
        `producer_pal_provider_${name}`,
        JSON.stringify({
          apiKey: name === "unsloth" ? "test-key" : "",
          model: "qwen3",
          baseUrl: root,
          thinking: "Default",
        }),
      );
    },
    [provider, baseUrl],
  );
  await page.goto(url);
}

/**
 * Answer as a local server at `root`: a refused chat, and an empty answer to
 * anything else (the model list).
 * @param page - Playwright page
 * @param root - The server's root URL, without `/v1`
 * @param message - The chat's error message
 */
async function routeServer(
  page: Page,
  root: string,
  message: string,
): Promise<void> {
  await page.route(`${root}/**`, (route) =>
    answer(route, route.request().url().endsWith("/chat/completions"), message),
  );
}

/**
 * @param route - The intercepted request
 * @param isChat - Whether it's the chat call, which is refused
 * @param message - The chat's error message
 */
async function answer(
  route: Route,
  isChat: boolean,
  message: string,
): Promise<void> {
  await (isChat
    ? route.fulfill({
        status: 400,
        json: { error: { message, type: "invalid_request_error" } },
      })
    : route.fulfill({ status: 200, json: { data: [], models: [] } }));
}

/**
 * @param page - Playwright page
 * @param fix - The app-specific fix the error must name
 */
async function expectFix(page: Page, fix: string): Promise<void> {
  await expect(page.getByText("The model isn't loaded.")).toBeVisible();
  await expect(page.getByText(fix)).toBeVisible();
}
