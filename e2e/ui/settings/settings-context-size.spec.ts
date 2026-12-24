// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Settings -> Connection -> Context size for LM Studio and Ollama. Both servers
// are stubbed: LM Studio statefully, so a reload changes what its model list
// says.

import { expect, type Page, test } from "@playwright/test";
import {
  expectNoConsoleOutput,
  installStubs,
  sendChatMessage,
  setupConsoleCapture,
  streamedChatReply,
} from "../ui-test-helpers";
import { loadSettings } from "./settings-test-helpers";

const captured = setupConsoleCapture();

const LM_STUDIO = "http://localhost:1234";
const OLLAMA = "http://localhost:11434";

/** A running LM Studio stub: what it holds, and what it was asked. */
interface LmStudio {
  /** Context length of each loaded instance, by id */
  instances: Map<string, number>;
  /** `<path> <body>` of every load and unload call, in order */
  calls: string[];
  /** Answer the load with this error instead of loading */
  failLoadWith?: string;
  /** Hold the load's answer until released */
  holdLoad?: Promise<void>;
}

test.describe("context size in Settings", () => {
  test("asks, then reloads LM Studio's model at the new size", async ({
    page,
  }) => {
    const lm = await stubLmStudio(page, [["qwen3", 4096]]);
    let release: () => void = () => {};

    lm.holdLoad = new Promise((resolve) => {
      release = resolve;
    });
    await openConnection(page, "lmstudio", "qwen3");

    await expect(page.getByText("Max 131,072. Loaded at 4,096.")).toBeVisible();

    await page.getByLabel("Context size (tokens)").fill("65536");
    await page.getByTestId("context-size-apply").click();

    // Asked first, and nothing has changed yet.
    await expect(page.getByTestId("context-size-confirm")).toContainText(
      "This reloads qwen3 at 65536 tokens. Anything else using it is affected.",
    );
    expect(lm.calls).toStrictEqual([]);

    await page.getByTestId("context-size-confirm-yes").click();

    // Progress while it loads.
    await expect(page.getByTestId("context-size-working")).toContainText(
      "Reloading qwen3 at 65536 tokens...",
    );
    release();
    await expect(page.getByTestId("context-size-done")).toHaveText(
      "qwen3 is loaded at 65536 tokens.",
    );
    expect(lm.calls).toStrictEqual([
      '/api/v1/models/unload {"instance_id":"qwen3"}',
      '/api/v1/models/load {"model":"qwen3","context_length":65536}',
    ]);
    await expect(
      page.getByText("Max 131,072. Loaded at 65,536."),
    ).toBeVisible();

    // Saved with the provider's settings.
    await page.getByRole("button", { name: "Save" }).click();
    expect(await storedContextLengths(page, "lmstudio")).toStrictEqual({
      qwen3: 65536,
    });
    expectNoConsoleOutput(captured);
  });

  test("changes nothing when the reload is declined", async ({ page }) => {
    const lm = await stubLmStudio(page, [["qwen3", 4096]]);

    await openConnection(page, "lmstudio", "qwen3");
    await page.getByLabel("Context size (tokens)").fill("65536");
    await page.getByTestId("context-size-apply").click();
    await page.getByTestId("context-size-confirm-no").click();

    await expect(page.getByTestId("context-size-confirm")).toBeHidden();
    expect(lm.calls).toStrictEqual([]);
    expectNoConsoleOutput(captured);
  });

  test("asks before loading a model listed as not loaded", async ({ page }) => {
    const lm = await stubLmStudio(page, []);

    await openConnection(page, "lmstudio", "qwen3");
    await page.getByLabel("Context size (tokens)").fill("32768");
    await page.getByLabel("Context size (tokens)").press("Enter");

    const confirm = page.getByTestId("context-size-confirm");

    await expect(confirm).toContainText(
      "qwen3 is listed as not loaded, but that can be wrong.",
    );
    expect(lm.calls).toStrictEqual([]);

    // Declining loads nothing.
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await expect(confirm).toBeHidden();
    expect(lm.calls).toStrictEqual([]);

    await page.getByTestId("context-size-apply").click();
    await confirm.getByRole("button", { name: "Load", exact: true }).click();

    await expect(page.getByTestId("context-size-done")).toHaveText(
      "qwen3 is loaded at 32768 tokens.",
    );
    expect(lm.calls).toStrictEqual([
      '/api/v1/models/load {"model":"qwen3","context_length":32768}',
    ]);
    expectNoConsoleOutput(captured);
  });

  test("refuses a size above the model's maximum, naming it", async ({
    page,
  }) => {
    const lm = await stubLmStudio(page, [["qwen3", 4096]]);

    await openConnection(page, "lmstudio", "qwen3");
    await page.getByLabel("Context size (tokens)").fill("999999");
    await page.getByTestId("context-size-apply").click();

    await expect(page.getByTestId("context-size-error")).toHaveText(
      `999999 tokens is more than "qwen3" supports (131072).`,
    );
    expect(lm.calls).toStrictEqual([]);
    expectNoConsoleOutput(captured);
  });

  test("shows LM Studio's error when the load fails, and says it's unloaded", async ({
    page,
  }) => {
    const lm = await stubLmStudio(page, [["qwen3", 4096]]);

    lm.failLoadWith = "Not enough memory";
    await openConnection(page, "lmstudio", "qwen3");
    await page.getByLabel("Context size (tokens)").fill("131072");
    await page.getByTestId("context-size-apply").click();
    await page.getByTestId("context-size-confirm-yes").click();

    await expect(page.getByTestId("context-size-error")).toHaveText(
      `Couldn't load "qwen3" at 131072 tokens: Not enough memory (It was unloaded first, so it isn't loaded now.)`,
    );
    // Nothing is recorded for a failed load.
    await page.getByRole("button", { name: "Save" }).click();
    expect(await storedContextLengths(page, "lmstudio")).toBeUndefined();
    // The browser logs the failed load's 500 itself.
    expect(captured.errors).toStrictEqual([
      "Failed to load resource: the server responded with a status of 500 (Internal Server Error)",
    ]);
    captured.errors.length = 0;
    expectNoConsoleOutput(captured);
  });

  test("makes an Ollama copy, and chats with it", async ({ page }) => {
    const ollama = await stubOllama(page);

    await openConnection(page, "ollama", "qwen3:30b");
    await expect(page.getByText("Max 40,960.")).toBeVisible();

    await page.getByLabel("Context size (tokens)").fill("32768");
    await page.getByTestId("context-size-apply").click();

    await expect(page.getByTestId("context-size-done")).toHaveText(
      "Ready: qwen3-ctx32768:30b exists. Save to use it in new conversations.",
    );
    expect(ollama.creates).toStrictEqual([
      {
        model: "qwen3-ctx32768:30b",
        from: "qwen3:30b",
        parameters: { num_ctx: 32768 },
        stream: false,
      },
    ]);

    await page.getByRole("button", { name: "Save" }).click();
    await sendChatMessage(page, "hello");
    await expect(page.getByText("reply from Ollama")).toBeVisible();
    expect(ollama.chatModels).toStrictEqual(["qwen3-ctx32768:30b"]);
    expectNoConsoleOutput(captured);
  });

  test("refuses an Ollama size above the model's maximum", async ({ page }) => {
    const ollama = await stubOllama(page);

    await openConnection(page, "ollama", "qwen3:30b");
    await page.getByLabel("Context size (tokens)").fill("100000");
    await page.getByTestId("context-size-apply").click();

    await expect(page.getByTestId("context-size-error")).toHaveText(
      `100000 tokens is more than "qwen3:30b" supports (40960).`,
    );
    expect(ollama.creates).toStrictEqual([]);
    expectNoConsoleOutput(captured);
  });
});

/**
 * Select a local provider and model, then open Settings.
 * @param page - Playwright page
 * @param provider - "lmstudio" or "ollama"
 * @param model - The saved model
 */
async function openConnection(
  page: Page,
  provider: string,
  model: string,
): Promise<void> {
  await page.addInitScript(
    ([name, modelId, baseUrl]) => {
      localStorage.setItem("producer_pal_current_provider", name as string);
      localStorage.setItem(
        `producer_pal_provider_${name}`,
        JSON.stringify({
          apiKey: "",
          model: modelId,
          baseUrl,
          thinking: "Default",
        }),
      );
    },
    [provider, model, `${provider === "ollama" ? OLLAMA : LM_STUDIO}/v1`],
  );
  await loadSettings(page);
  // The control is settled once the server's list has arrived.
  await expect(page.getByTestId("context-size")).toContainText(/Max [\d,]+\./);
}

/**
 * @param page - Playwright page
 * @param provider - Provider whose stored settings to read
 * @returns Its stored `contextLengths`
 */
function storedContextLengths(
  page: Page,
  provider: string,
): Promise<Record<string, number> | undefined> {
  return page.evaluate(
    (name) =>
      JSON.parse(localStorage.getItem(`producer_pal_provider_${name}`) ?? "{}")
        .contextLengths as Record<string, number> | undefined,
    provider,
  );
}

/**
 * Stand in for LM Studio with one model, "qwen3" (maximum 131072).
 * @param page - Playwright page
 * @param loaded - Instances loaded to start with, as [id, context length]
 * @returns The stub's state, which a test may change
 */
async function stubLmStudio(
  page: Page,
  loaded: [string, number][],
): Promise<LmStudio> {
  await installStubs(page);

  const lm: LmStudio = { instances: new Map(loaded), calls: [] };

  await page.route(`${LM_STUDIO}/**`, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const body = request.postData() ?? "";

    if (path === "/api/v1/models/unload" || path === "/api/v1/models/load") {
      lm.calls.push(`${path} ${body}`);
    }

    if (path === "/api/v1/models/unload") {
      lm.instances.clear();
      await route.fulfill({ json: { instance_id: "qwen3" } });
    } else if (path === "/api/v1/models/load") {
      await lm.holdLoad;

      if (lm.failLoadWith != null) {
        await route.fulfill({
          status: 500,
          json: { error: { type: "load_failed", message: lm.failLoadWith } },
        });

        return;
      }

      const length = (JSON.parse(body) as { context_length: number })
        .context_length;

      lm.instances.set("qwen3", length);
      await route.fulfill({
        json: { type: "llm", instance_id: "qwen3", status: "loaded" },
      });
    } else if (path === "/api/v1/models") {
      await route.fulfill({
        json: {
          models: [
            {
              key: "qwen3",
              type: "llm",
              max_context_length: 131072,
              loaded_instances: [...lm.instances].map(([id, length]) => ({
                id,
                config: { context_length: length },
              })),
            },
          ],
        },
      });
    } else {
      await route.fulfill({ status: 404, json: {} });
    }
  });

  return lm;
}

/**
 * Stand in for Ollama with one installed model, "qwen3:30b" (maximum 40960).
 * @param page - Playwright page
 * @returns The creates it was asked for, and the models chatted with
 */
async function stubOllama(
  page: Page,
): Promise<{ creates: unknown[]; chatModels: string[] }> {
  await installStubs(page);

  const seen = { creates: [] as unknown[], chatModels: [] as string[] };

  await page.route(`${OLLAMA}/**`, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const body = request.postData() ?? "{}";

    if (path === "/api/create") {
      seen.creates.push(JSON.parse(body));
      await route.fulfill({ json: { status: "success" } });
    } else if (path === "/api/show") {
      await route.fulfill({
        json: {
          capabilities: ["completion"],
          model_info: { "qwen3.context_length": 40960 },
        },
      });
    } else if (path === "/api/tags") {
      await route.fulfill({
        json: { models: [{ name: "qwen3:30b", capabilities: ["completion"] }] },
      });
    } else if (path === "/v1/chat/completions") {
      seen.chatModels.push((JSON.parse(body) as { model: string }).model);
      await route.fulfill({
        headers: { "content-type": "text/event-stream" },
        body: streamedChatReply("reply from Ollama"),
      });
    } else {
      await route.fulfill({ json: { models: [] } });
    }
  });

  return seen;
}
