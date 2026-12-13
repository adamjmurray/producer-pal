// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// The caller's call _meta reaches the device: it is how the device tells a
// Codex code-mode call apart.

import { describe, expect, it, vi } from "vitest";
import { CLIENT_TOOL_TIMEOUT_MS } from "#src/shared/config.ts";
import { partialModule } from "./helpers/partial-module-test-helpers.ts";
import {
  mockClient,
  mockServer,
  mockStandardTools,
  mockTransport,
  serverInfoCalls,
  startAndGetCallHandler,
  type TestBridge,
  useBridgeStandIns,
} from "./helpers/stdio-http-bridge-test-helpers.ts";

vi.mock(import("@modelcontextprotocol/sdk/client/index.js"), () =>
  partialModule({
    Client: vi.fn(function () {
      return mockClient;
    }),
  }),
);

vi.mock(import("@modelcontextprotocol/sdk/client/streamableHttp.js"), () =>
  partialModule({
    StreamableHTTPClientTransport: vi.fn(function () {
      return mockTransport;
    }),
  }),
);

vi.mock(import("@modelcontextprotocol/sdk/server/index.js"), () =>
  partialModule({
    Server: vi.fn(function (info: unknown) {
      serverInfoCalls.push(info);

      return mockServer;
    }),
  }),
);

vi.mock(import("@modelcontextprotocol/sdk/server/stdio.js"), () =>
  partialModule({
    StdioServerTransport: vi.fn(function () {
      return mockTransport;
    }),
  }),
);

vi.mock(import("@modelcontextprotocol/sdk/types.js"), () =>
  partialModule({
    CallToolRequestSchema: "CallToolRequestSchema",
    ListToolsRequestSchema: "ListToolsRequestSchema",
    ErrorCode: { ConnectionClosed: -32000 },
  }),
);

vi.mock(import("#src/mcp-server/create-mcp-server.ts"), () =>
  partialModule({
    createMcpServer: vi.fn(() => ({ _registeredTools: mockStandardTools })),
  }),
);

vi.mock(import("../file-logger.ts"), () => ({
  logger: { info: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

// Import the class after mocking
import { StdioHttpBridge } from "../stdio-http-bridge.ts";

describe("StdioHttpBridge call _meta", () => {
  useBridgeStandIns();

  it.each([
    [
      "the caller's _meta, without its progress token",
      { progressToken: 7, callId: "exec-1", "x-codex-turn-metadata": {} },
      { _meta: { callId: "exec-1", "x-codex-turn-metadata": {} } },
    ],
    [
      "no _meta when the caller sent only a progress token",
      { progressToken: 7 },
      {},
    ],
    ["no _meta when the caller sent none", undefined, {}],
  ])("forwards %s", async (_label, meta, forwarded) => {
    const bridge = new StdioHttpBridge(
      "http://localhost:3350/mcp",
    ) as unknown as TestBridge;
    const callToolHandler = await startAndGetCallHandler(bridge);

    mockClient.callTool.mockResolvedValue({ content: [] });

    await callToolHandler({
      params: {
        name: "ppal-connect",
        arguments: {},
        ...(meta != null ? { _meta: meta } : {}),
      },
    });

    expect(mockClient.callTool).toHaveBeenCalledWith(
      { name: "ppal-connect", arguments: {}, ...forwarded },
      undefined,
      { timeout: CLIENT_TOOL_TIMEOUT_MS, signal: expect.any(AbortSignal) },
    );
  });
});
