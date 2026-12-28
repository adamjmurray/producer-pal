// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, it, expect, vi, beforeEach } from "vitest";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import {
  BRIEFING_REQUEST_HEADER,
  BUILT_IN_CLIENT_HEADER,
  DISABLED_TOOLS_HEADER,
  SAMPLE_AUDIO_HEADER,
  SMALL_MODEL_MODE_HEADER,
} from "#src/shared/config";
import { NOTATION_HEADER } from "#src/shared/notation";
import {
  createConnectedMcpClient,
  filterEnabledTools,
  type McpToolDefinition,
} from "#webui/chat/helpers/mcp-client-connection";
import { createConfig } from "#webui/chat/sdk/tests/client-test-helpers";
import { fetchSubagentBriefing } from "#webui/chat/sdk/subagent/subagent-briefing";

const mockConnect = vi.fn().mockResolvedValue(undefined);

// @ts-expect-error - Mock doesn't need full Client implementation
vi.mock(import("@modelcontextprotocol/sdk/client/index.js"), () => ({
  Client: class MockClient {
    connect = mockConnect;
  },
}));

vi.mock(import("@modelcontextprotocol/sdk/client/streamableHttp.js"), () => ({
  StreamableHTTPClientTransport: vi.fn(),
}));

const mockTransport = vi.mocked(StreamableHTTPClientTransport);

/**
 * Assert what the connection sends on every request.
 * @param headers - The expected headers, besides the two every connection sends
 */
function expectHeaders(headers: Record<string, string>): void {
  expect(mockTransport.mock.calls[0]?.[1]?.requestInit?.headers).toStrictEqual({
    ...headers,
    [BUILT_IN_CLIENT_HEADER]: "true",
    [SAMPLE_AUDIO_HEADER]: "false",
  });
}

const tools: McpToolDefinition[] = [
  { name: "tool-a", inputSchema: {} },
  { name: "tool-b", inputSchema: {} },
  { name: "tool-c", inputSchema: {} },
];

describe("filterEnabledTools", () => {
  it("returns all tools when enabledTools is undefined", () => {
    expect(filterEnabledTools(tools)).toStrictEqual(tools);
  });

  it("filters out explicitly disabled tools", () => {
    const result = filterEnabledTools(tools, { "tool-b": false });

    expect(result).toStrictEqual([tools[0], tools[2]]);
  });

  it("keeps tools that are explicitly enabled", () => {
    const result = filterEnabledTools(tools, {
      "tool-a": true,
      "tool-b": false,
    });

    expect(result).toStrictEqual([tools[0], tools[2]]);
  });

  it("returns empty array when all tools are disabled", () => {
    const result = filterEnabledTools(tools, {
      "tool-a": false,
      "tool-b": false,
      "tool-c": false,
    });

    expect(result).toStrictEqual([]);
  });
});

describe("createConnectedMcpClient", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates and connects an MCP client", async () => {
    const client = await createConnectedMcpClient("http://localhost:3000/mcp");

    expect(client).toBeDefined();
    expect(mockConnect).toHaveBeenCalledOnce();
  });

  it("sends its requests in order", async () => {
    await createConnectedMcpClient("http://localhost:3000/mcp");

    // Behavior is covered by in-order-fetch.test.ts.
    expect(mockTransport.mock.calls[0]?.[1]?.fetch).toBeTypeOf("function");
  });

  it("always marks itself a built-in client that takes no audio, and sends no profile header when smallModelMode is omitted", async () => {
    await createConnectedMcpClient("http://localhost:3000/mcp");

    // Voice paths omit the flag and must fall back to the global config value.
    expectHeaders({});
  });

  it("sends the small-model-mode header true when enabled", async () => {
    await createConnectedMcpClient("http://localhost:3000/mcp", true);

    expectHeaders({ [SMALL_MODEL_MODE_HEADER]: "true" });
  });

  it("sends the small-model-mode header false when explicitly disabled", async () => {
    // Explicit false is authoritative for this caller, overriding the global.
    await createConnectedMcpClient("http://localhost:3000/mcp", false);

    expectHeaders({ [SMALL_MODEL_MODE_HEADER]: "false" });
  });

  it("lists only the explicitly disabled tools in the disabled-tools header", async () => {
    await createConnectedMcpClient("http://localhost:3000/mcp", undefined, {
      "tool-a": true,
      "tool-b": false,
      "tool-c": false,
    });

    expectHeaders({ [DISABLED_TOOLS_HEADER]: "tool-b,tool-c" });
  });

  it("sends both headers when both apply", async () => {
    await createConnectedMcpClient("http://localhost:3000/mcp", true, {
      "tool-b": false,
    });

    expectHeaders({
      [SMALL_MODEL_MODE_HEADER]: "true",
      [DISABLED_TOOLS_HEADER]: "tool-b",
    });
  });

  it("sends no disabled-tools header when nothing is disabled", async () => {
    // An all-enabled map must leave the server's toolset alone, not send "".
    await createConnectedMcpClient("http://localhost:3000/mcp", undefined, {
      "tool-a": true,
    });

    expectHeaders({});
  });

  it("sends the notation header when a notation is given", async () => {
    await createConnectedMcpClient(
      "http://localhost:3000/mcp",
      undefined,
      undefined,
      "stark",
    );

    expectHeaders({ [NOTATION_HEADER]: "stark" });
  });

  it("sends no notation header when it is omitted", async () => {
    // The main chat leaves notation to the device's global setting.
    await createConnectedMcpClient("http://localhost:3000/mcp");

    expectHeaders({});
  });

  it("sends all the per-request headers together", async () => {
    await createConnectedMcpClient(
      "http://localhost:3000/mcp",
      true,
      { "tool-b": false },
      "midi-json",
    );

    expectHeaders({
      [SMALL_MODEL_MODE_HEADER]: "true",
      [DISABLED_TOOLS_HEADER]: "tool-b",
      [NOTATION_HEADER]: "midi-json",
    });
  });
});

describe("a subagent's MCP connection and its briefing", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("send the same profile, sample audio included", async () => {
    vi.clearAllMocks();

    const fetchMock = vi.fn().mockResolvedValue({ ok: false });

    vi.stubGlobal("fetch", fetchMock);

    const config = createConfig({
      notation: "stark",
      smallModelMode: false,
      enabledTools: { "tool-b": false },
    });

    await createConnectedMcpClient(
      "http://localhost:3000/mcp",
      config.smallModelMode,
      config.enabledTools,
      config.notation,
    );
    await fetchSubagentBriefing(config);

    // Otherwise the briefing teaches sample-audio to a worker whose
    // ppal-read-clip refuses it.
    const connection = mockTransport.mock.calls[0]?.[1]?.requestInit?.headers;
    const briefing = fetchMock.mock.calls[0]?.[1]?.headers;
    const profile = {
      [NOTATION_HEADER]: "stark",
      [SMALL_MODEL_MODE_HEADER]: "false",
      [DISABLED_TOOLS_HEADER]: "tool-b",
      [SAMPLE_AUDIO_HEADER]: "false",
    };

    expect(connection).toStrictEqual({
      ...profile,
      [BUILT_IN_CLIENT_HEADER]: "true",
    });
    expect(briefing).toStrictEqual({
      ...profile,
      [BRIEFING_REQUEST_HEADER]: "1",
    });
  });
});
