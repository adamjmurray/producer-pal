// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it, vi, beforeEach } from "vitest";
import { CLIENT_TOOL_TIMEOUT_MS } from "#src/shared/config";

// Mock MCP client helpers. connectAndListTools is deliberately NOT mocked — it
// owns the close-on-catalog-failure path asserted below.
vi.mock(import("#webui/chat/helpers/mcp-client-connection"), () => ({
  createConnectedMcpClient: vi.fn(),
  filterEnabledTools: vi.fn((tools) => tools),
}));

import {
  createConnectedMcpClient,
  filterEnabledTools,
} from "#webui/chat/helpers/mcp-client-connection";
import { createMcpTools } from "#webui/chat/sdk/mcp-tools";

describe("createMcpTools", () => {
  const mockTools = [
    {
      name: "ppal-connect",
      description: "Connect to Ableton",
      inputSchema: {
        type: "object" as const,
        properties: {},
      },
    },
    {
      name: "ppal-read",
      description: "Read the Live Set",
      inputSchema: {
        type: "object" as const,
        properties: {
          trackId: { type: "string" as const },
        },
      },
    },
  ];

  const mockCallTool = vi.fn().mockResolvedValue({
    content: [{ type: "text", text: "result" }],
  });

  /**
   * Fail the catalog read on a connected client and assert the failure surfaces.
   * @param close - The client's close spy, which the failure path must call
   */
  async function expectCatalogFailure(close: ReturnType<typeof vi.fn>) {
    (createConnectedMcpClient as ReturnType<typeof vi.fn>).mockResolvedValue({
      listTools: vi.fn().mockRejectedValue(new Error("catalog unavailable")),
      callTool: mockCallTool,
      close,
    });

    await expect(createMcpTools("http://localhost:3000/mcp")).rejects.toThrow(
      "catalog unavailable",
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
    (createConnectedMcpClient as ReturnType<typeof vi.fn>).mockResolvedValue({
      listTools: vi.fn().mockResolvedValue({ tools: mockTools }),
      callTool: mockCallTool,
    });
  });

  it("creates AI SDK tools from MCP server", async () => {
    const { tools } = await createMcpTools("http://localhost:3000/mcp");

    expect(Object.keys(tools)).toStrictEqual(["ppal-connect", "ppal-read"]);
  });

  it("connects to MCP server with the given URL", async () => {
    await createMcpTools("http://custom:9000/mcp");

    expect(createConnectedMcpClient).toHaveBeenCalledWith(
      "http://custom:9000/mcp",
      undefined,
      undefined,
      undefined,
    );
  });

  it("forwards smallModelMode to the MCP client (per-request header)", async () => {
    await createMcpTools("http://localhost:3000/mcp", undefined, true);

    expect(createConnectedMcpClient).toHaveBeenCalledWith(
      "http://localhost:3000/mcp",
      true,
      undefined,
      undefined,
    );
  });

  it("forwards notation to the MCP client (per-request header)", async () => {
    await createMcpTools(
      "http://localhost:3000/mcp",
      undefined,
      undefined,
      "stark",
    );

    expect(createConnectedMcpClient).toHaveBeenCalledWith(
      "http://localhost:3000/mcp",
      undefined,
      undefined,
      "stark",
    );
  });

  it("filters tools based on enabledTools map", async () => {
    const enabledTools = { "ppal-connect": true, "ppal-read": false };

    await createMcpTools("http://localhost:3000/mcp", enabledTools);

    expect(filterEnabledTools).toHaveBeenCalledWith(mockTools, enabledTools);
  });

  it("forwards enabledTools to the MCP client so the server withholds them too", async () => {
    const enabledTools = { "ppal-read": false };

    await createMcpTools("http://localhost:3000/mcp", enabledTools, false);

    expect(createConnectedMcpClient).toHaveBeenCalledWith(
      "http://localhost:3000/mcp",
      false,
      enabledTools,
      undefined,
    );
  });

  it("sets tool descriptions", async () => {
    const { tools } = await createMcpTools("http://localhost:3000/mcp");

    expect(tools["ppal-connect"]!.description).toBe("Connect to Ableton");
    expect(tools["ppal-read"]!.description).toBe("Read the Live Set");
  });

  it("creates executable tools that call mcpClient.callTool", async () => {
    const { tools } = await createMcpTools("http://localhost:3000/mcp");

    const execute = tools["ppal-connect"]!.execute!;
    const result = await execute(
      { arg: "value" },
      {
        toolCallId: "tc1",
        messages: [],
        abortSignal: new AbortController().signal,
        context: undefined,
      },
    );

    expect(mockCallTool).toHaveBeenCalledWith(
      { name: "ppal-connect", arguments: { arg: "value" } },
      undefined,
      { timeout: CLIENT_TOOL_TIMEOUT_MS },
    );
    expect(result).toStrictEqual([{ type: "text", text: "result" }]);
  });

  it("throws on MCP error responses with extracted text", async () => {
    mockCallTool.mockResolvedValueOnce({
      content: [{ type: "text", text: "Invalid bar|beat format" }],
      isError: true,
    });

    const { tools } = await createMcpTools("http://localhost:3000/mcp");
    const execute = tools["ppal-connect"]!.execute!;

    await expect(
      execute(
        {},
        {
          toolCallId: "tc1",
          messages: [],
          abortSignal: new AbortController().signal,
          context: undefined,
        },
      ),
    ).rejects.toThrow("Invalid bar|beat format");
  });

  it("swaps an audio block for a note, so no base64 reaches the context", async () => {
    mockCallTool.mockResolvedValueOnce({
      content: [
        { type: "text", text: "{id:1}" },
        { type: "audio", data: "UklGRg==", mimeType: "audio/wav" },
      ],
    });

    const { tools } = await createMcpTools("http://localhost:3000/mcp");
    const output: unknown = await tools["ppal-read"]!.execute!(
      {},
      {
        toolCallId: "tc1",
        messages: [],
        abortSignal: new AbortController().signal,
        context: undefined,
      },
    );

    expect(output).toStrictEqual([
      { type: "text", text: "{id:1}" },
      {
        type: "text",
        text: "[audio/wav not passed on: this chat can't play audio to the model]",
      },
    ]);
  });

  it("closes the connection when the catalog read fails", async () => {
    // The caller only learns of the client through a successful return, so a
    // throw here would strand an open transport nothing can reach.
    const close = vi.fn().mockResolvedValue(undefined);

    await expectCatalogFailure(close);
    expect(close).toHaveBeenCalledOnce();
  });

  it("reports the original failure even when the close fails too", async () => {
    const close = vi.fn().mockRejectedValue(new Error("socket already gone"));

    await expectCatalogFailure(close);
  });

  it("returns the MCP client", async () => {
    const { mcpClient } = await createMcpTools("http://localhost:3000/mcp");

    expect(mcpClient).toBeDefined();
    expect(mcpClient).toHaveProperty("listTools");
  });
});
