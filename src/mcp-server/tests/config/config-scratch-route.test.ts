// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { existsSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { setupExpressAppServer } from "../express-app-test-helpers.ts";

// Imported on each call: the app may hold a different copy of the module than
// a static import would.
async function scratchDir(): Promise<string | null> {
  const store =
    await import("../../helpers/config-store/scratch-config-dir.ts");

  return store.scratchConfigDir();
}

async function getJson(response: Response): Promise<Record<string, unknown>> {
  return (await response.json()) as Record<string, unknown>;
}

describe("POST /config scratchConfig", () => {
  const appState = setupExpressAppServer();

  afterEach(async () => {
    await appState.postConfig({ scratchConfig: false });
  });

  it("is not listed by GET /config until set", async () => {
    expect(await getJson(await fetch(appState.configUrl))).not.toHaveProperty(
      "scratchConfig",
    );
  });

  it("moves user content to a new folder per call, then back", async () => {
    const on = await getJson(
      await appState.postConfig({ scratchConfig: true }),
    );
    const first = await scratchDir();

    expect(on.scratchConfig).toBe(true);
    expect(first).not.toBeNull();

    await appState.postConfig({ scratchConfig: true });
    const second = await scratchDir();

    expect(second).not.toBe(first);
    expect(existsSync(first as string)).toBe(false);

    const off = await getJson(
      await appState.postConfig({ scratchConfig: false }),
    );

    expect(off).not.toHaveProperty("scratchConfig");
    expect(await scratchDir()).toBeNull();
    expect(existsSync(second as string)).toBe(false);
  });

  it("refuses a value that isn't a boolean", async () => {
    const response = await appState.postConfig({ scratchConfig: "yes" });

    expect(response.status).toBe(400);
    expect(await scratchDir()).toBeNull();
  });
});
