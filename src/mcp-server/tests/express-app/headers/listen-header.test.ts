// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  DISABLED_TOOLS_HEADER,
  SAMPLE_AUDIO_HEADER,
  SMALL_MODEL_MODE_HEADER,
} from "#src/shared/config.ts";
import { setupExpressAppServer } from "../../express-app-test-helpers.ts";
import { listToolNames } from "./mcp-header-test-helpers.ts";

const app = setupExpressAppServer();
const enabled = { "x-producer-pal-listen": "true" };

describe("listening to processed audio", () => {
  it("requires a separate opt-in per request", async () => {
    expect(await listToolNames(app.serverUrl, enabled)).toContain(
      "ppal-listen",
    );
    expect(await listToolNames(app.serverUrl, {})).not.toContain("ppal-listen");
    expect(
      await listToolNames(app.serverUrl, { [SAMPLE_AUDIO_HEADER]: "true" }),
    ).not.toContain("ppal-listen");
  });

  it.each<Record<string, string>>([
    { [SMALL_MODEL_MODE_HEADER]: "true" },
    { [DISABLED_TOOLS_HEADER]: "ppal-listen" },
  ])("respects %o", async (headers) => {
    expect(
      await listToolNames(app.serverUrl, { ...enabled, ...headers }),
    ).not.toContain("ppal-listen");
  });
});
