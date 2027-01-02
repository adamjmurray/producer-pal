// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";

// vi.hoisted so the spies exist before the hoisted mock factories run.
const { callTool, listTools, transportOptions } = vi.hoisted(() => ({
  callTool: vi.fn(),
  listTools: vi.fn(),
  transportOptions: vi.fn(),
}));

// `as never` on each stand-in: Vitest checks a factory against the real module,
// and these cover only the handful of members the bridge touches.
vi.mock(import("@modelcontextprotocol/sdk/client/index.js"), () => ({
  Client: class {
    connect = vi.fn();
    listTools = listTools;

    // A method, not a field: createMcpTools' client overrides it.
    callTool(...args: unknown[]): unknown {
      return callTool(...args);
    }
  } as never,
}));

vi.mock(import("@modelcontextprotocol/sdk/client/streamableHttp.js"), () => ({
  StreamableHTTPClientTransport: class {
    constructor(_url: URL, options?: unknown) {
      transportOptions(options);
    }
  } as never,
}));

import {
  BUILT_IN_CLIENT_HEADER,
  CLIENT_TOOL_TIMEOUT_MS,
  SAMPLE_AUDIO_HEADER,
} from "#src/shared/config.ts";
import { connectMcp, createMcpTools } from "../mcp.ts";

beforeEach(() => {
  vi.clearAllMocks();
  listTools.mockResolvedValue({
    tools: [
      {
        name: "ppal-create-clip",
        description: "Create a clip",
        inputSchema: { type: "object", properties: {} },
      },
    ],
  });
});

/**
 * Run the generated tool's execute with one tool-call id.
 *
 * @param toolCallId - The AI SDK tool-call id to pass through
 * @returns The execute return value and the errored-id set
 */
async function runExecute(
  toolCallId: string,
): Promise<{ output: unknown; erroredToolCallIds: Set<string> }> {
  const { tools, erroredToolCallIds } = await createMcpTools(
    "http://localhost:3350/mcp",
  );
  // Narrowed to the two arguments this execute reads; the SDK's full
  // ToolExecutionOptions carries several more the bridge ignores.
  const execute = tools["ppal-create-clip"]?.execute as
    | ((
        args: Record<string, unknown>,
        options: { toolCallId: string },
      ) => Promise<unknown>)
    | undefined;

  if (execute == null) {
    throw new Error("tool has no execute");
  }

  const output = await execute({}, { toolCallId });

  return { output, erroredToolCallIds };
}

describe("createMcpTools — errored tool-call ids", () => {
  it("records the id when the MCP result reports isError", async () => {
    callTool.mockResolvedValue({
      content: [{ type: "text", text: "Error: no such track" }],
      isError: true,
    });

    const { erroredToolCallIds } = await runExecute("call_a");

    expect([...erroredToolCallIds]).toStrictEqual(["call_a"]);
  });

  it("records nothing for a successful result", async () => {
    callTool.mockResolvedValue({
      content: [{ type: "text", text: "{id: '1'}" }],
    });

    const { erroredToolCallIds } = await runExecute("call_a");

    expect([...erroredToolCallIds]).toStrictEqual([]);
  });

  it("returns the MCP content untouched, error or not", async () => {
    // This value is serialized into the model's context — folding the flag into
    // it would change what every eval run sees, and shift the scores.
    const content = [{ type: "text", text: "Error: no such track" }];

    callTool.mockResolvedValue({ content, isError: true });

    const { output } = await runExecute("call_a");

    expect(output).toStrictEqual(content);
  });
});

describe("the request headers", () => {
  it("mark createMcpTools a built-in client, whose calls wait as long, and turn sample audio off", async () => {
    callTool.mockResolvedValue({ content: [] });

    await runExecute("call_a");

    expect(transportOptions).toHaveBeenCalledExactlyOnceWith({
      requestInit: {
        headers: {
          [BUILT_IN_CLIENT_HEADER]: "true",
          [SAMPLE_AUDIO_HEADER]: "false",
        },
      },
      // Keeps the calls of one step in order (see in-order-fetch.ts).
      fetch: expect.any(Function),
    });
    expect(callTool.mock.calls[0]?.[2]).toStrictEqual({
      timeout: CLIENT_TOOL_TIMEOUT_MS,
    });
  });

  it("turn sample audio on when asked", async () => {
    await createMcpTools("http://localhost:3350/mcp", true);

    expect(transportOptions).toHaveBeenLastCalledWith(
      expect.objectContaining({
        requestInit: {
          headers: {
            [BUILT_IN_CLIENT_HEADER]: "true",
            [SAMPLE_AUDIO_HEADER]: "true",
          },
        },
      }),
    );
  });

  it("come with a client whose direct calls wait as long, unless told otherwise", async () => {
    const { mcpClient } = await createMcpTools("http://localhost:3350/mcp");
    const call = { name: "ppal-read-track", arguments: {} };

    await mcpClient.callTool(call);
    await mcpClient.callTool(call, undefined, { timeout: 5 });

    expect(callTool.mock.calls.map(([, , options]) => options)).toStrictEqual([
      { timeout: CLIENT_TOOL_TIMEOUT_MS },
      { timeout: 5 },
    ]);
  });

  it("are not sent by connectMcp, whose callers use the SDK's 60s default", async () => {
    await connectMcp("http://localhost:3350/mcp");

    expect(transportOptions).toHaveBeenCalledExactlyOnceWith({
      fetch: expect.any(Function),
    });
  });
});
