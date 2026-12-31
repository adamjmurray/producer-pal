// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  BUILT_IN_CLIENT_HEADER,
  DEFAULT_BUILT_IN_TIMEOUT_MS,
  DEFAULT_MCP_TIMEOUT_MS,
} from "#src/shared/config.ts";
import { setupExpressAppServer } from "../../express-app-test-helpers.ts";
import { callToolRequestContext } from "./mcp-header-test-helpers.ts";

describe("POST /mcp built-in client header", () => {
  const appState = setupExpressAppServer();

  it.each([
    [undefined, DEFAULT_MCP_TIMEOUT_MS],
    ["true", DEFAULT_BUILT_IN_TIMEOUT_MS],
    ["false", DEFAULT_MCP_TIMEOUT_MS],
    ["yes", DEFAULT_MCP_TIMEOUT_MS],
  ])("header %s gets a %dms timeout", async (header, expected) => {
    const context = await callToolRequestContext(
      appState.serverUrl,
      header == null ? {} : { [BUILT_IN_CLIENT_HEADER]: header },
      "ppal-read-clip",
    );

    expect(context.timeoutMs).toBe(expected);
  });
});
