// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Shared mock objects and assertion helpers for the stdio-to-HTTP bridge tests.
 *
 * The `vi.mock` calls themselves have to stay in the test file (they're hoisted
 * per-file), but their factories close over the mock objects here, so this
 * module owns them. Nothing reads a mock during module init — the factories
 * only dereference them when the mocked constructor is actually called — so
 * importing this from a test file that mocks the SDK is safe.
 */
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { afterEach, beforeEach, expect, vi, type Mock } from "vitest";
import { z } from "zod";
import { PORTAL_VERSION_HEADER, VERSION } from "#src/shared/config.ts";
import { type BridgeOptions } from "../../portal-settings.ts";
import { StdioHttpBridge } from "../../stdio-http-bridge.ts";

export const mockClient = {
  connect: vi.fn(),
  close: vi.fn(),
  listTools: vi.fn(),
  callTool: vi.fn(),
  getServerVersion: vi.fn(),
};

/** The identity (name, version) each mocked Server was constructed with. */
export const serverInfoCalls: unknown[] = [];

export const mockServer = {
  setRequestHandler: vi.fn(),
  connect: vi.fn(),
  close: vi.fn(),
  sendToolListChanged: vi.fn(),
  getClientVersion: vi.fn(),
};

export const mockTransport = {};

export const mockStandardTools = {
  "ppal-read-live-set": {
    title: "Read Live Set",
    description: "Read comprehensive information about the Live Set",
    inputSchema: z.object({}),
    enabled: true,
  },
  "ppal-create-clip": {
    title: "Create Clip",
    description: "Creates MIDI clips in Session or Arrangement",
    inputSchema: z.object({}),
    enabled: true,
  },
};

export const mockLiveApiTool = {
  "ppal-live-api": {
    title: "Live API",
    description: "Direct access to the Ableton Live Object Model.",
    inputSchema: z.object({}),
    enabled: true,
  },
};

/** The bridge's private surface, reached directly by the tests. */
export interface TestBridge {
  httpUrl: string;
  mcpServer: object | null;
  httpClient: object | null;
  isConnected: boolean;
  smallModelMode: boolean;
  fallbackTools: {
    tools: Array<{
      name: string;
      title?: string;
      description: string;
      inputSchema: object;
    }>;
  };
  start: () => Promise<void>;
  stop: () => Promise<void>;
  _createMisconfiguredUrlResponse: () => {
    content: Array<{ type: string; text: string }>;
    isError: boolean;
  };
  _ensureHttpConnection: (timeoutMs?: number) => Promise<void>;
}

/** Clears the stand-in client so its connect and close both succeed. */
export function resetClientToConnect(): void {
  vi.clearAllMocks();
  dropQueuedClientCalls();
  mockClient.connect.mockResolvedValue(undefined);
  mockClient.close.mockResolvedValue(undefined);
}

/** Drops any connect or close behavior a test left queued on the client. */
export function dropQueuedClientCalls(): void {
  mockClient.connect.mockReset();
  mockClient.close.mockReset();
}

/**
 * The next connect never answers until the client is closed.
 * @param closeFails - Whether every close rejects as well (the timer's and the
 *   failed connect's own)
 */
export function hangUntilClosed(closeFails = false): void {
  let release: (error: Error) => void = () => {};

  mockClient.connect.mockImplementationOnce(
    () => new Promise<void>((_resolve, reject) => (release = reject)),
  );
  mockClient.close.mockImplementation(() => {
    release(new Error("Connection closed"));

    return closeFails
      ? Promise.reject(new Error("close failed"))
      : Promise.resolve();
  });
}

/**
 * The next connect stays open until the returned function is called.
 * @returns Finishes the connect
 */
export function holdNextConnect(): () => void {
  let finish: () => void = () => {};

  mockClient.connect.mockImplementationOnce(
    () => new Promise<void>((resolve) => (finish = resolve)),
  );

  return () => finish();
}

/**
 * Get a registered handler from mockServer.setRequestHandler calls
 * @param schema - Schema name to find (e.g., "CallToolRequestSchema")
 * @param which - Which matching call to return
 * @returns The handler function
 */
export function getHandler(
  schema: string,
  which: "first" | "last" = "first",
): (request: unknown) => Promise<unknown> {
  const calls = (mockServer.setRequestHandler as Mock).mock.calls.filter(
    (c: unknown[]) => c[0] === schema,
  );

  return which === "last" ? calls.at(-1)?.[1] : calls[0]?.[1];
}

/**
 * Connect a fresh bridge built with `options` and assert the request headers it
 * gave its transport. The portal's version header is always expected on top of
 * `expectedHeaders`. Also asserts nothing was POSTed to /config: these settings
 * are per-client, and a push would change them device-wide.
 * @param options - Bridge constructor options
 * @param expectedHeaders - Expected request headers besides the version
 */
export async function expectRequestHeaders(
  options: BridgeOptions,
  expectedHeaders: Record<string, string>,
): Promise<void> {
  const fetchSpy = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response("{}"));
  const testBridge = new StdioHttpBridge(
    "http://localhost:3350/mcp",
    options,
  ) as unknown as TestBridge;

  mockClient.connect.mockResolvedValue(undefined);

  await testBridge._ensureHttpConnection();

  const transportMock = StreamableHTTPClientTransport as unknown as Mock;

  expect(transportMock.mock.calls.at(-1)?.[1]).toStrictEqual({
    requestInit: {
      headers: { [PORTAL_VERSION_HEADER]: VERSION, ...expectedHeaders },
    },
  });
  expect(fetchSpy).not.toHaveBeenCalled();

  fetchSpy.mockRestore();
}

/**
 * Create a tool call request object for handler tests.
 * @param name - Tool name
 * @param args - Tool arguments
 * @returns Request object
 */
export function callToolRequest(
  name = "test-tool",
  args: Record<string, unknown> = {},
): { params: { name: string; arguments: Record<string, unknown> } } {
  return { params: { name, arguments: args } };
}

/**
 * Start the bridge and return the call tool handler.
 * @param b - Bridge instance
 * @returns The CallToolRequestSchema handler
 */
export async function startAndGetCallHandler(
  b: TestBridge,
): Promise<(request: unknown) => Promise<unknown>> {
  mockServer.connect.mockResolvedValue(undefined);
  await b.start();

  return getHandler("CallToolRequestSchema");
}

/**
 * Assert that an error response's text contains common Producer Pal branding.
 * @param response - Error response object
 * @param response.content - Array of content items with type and text
 */
export function expectBrandedErrorText(response: {
  content: Array<{ type: string; text: string }>;
}): void {
  expect(response.content[0]?.text).toContain("producer-pal.org");
  expect(response.content[0]?.text).toContain(`(Producer Pal ${VERSION})`);
}

/**
 * Set up mocks for a successful tool call and invoke the handler.
 * @param handler - The call tool handler
 * @param request - The tool call request
 * @param request.params - The request parameters
 * @param request.params.name - The tool name
 * @param request.params.arguments - The tool arguments
 * @returns The tool result
 */
export async function callToolSuccessfully(
  handler: (request: unknown) => Promise<unknown>,
  request: { params: { name: string; arguments?: Record<string, unknown> } },
): Promise<unknown> {
  const toolResult = { content: [{ type: "text", text: "Success" }] };

  mockClient.connect.mockResolvedValue(undefined);
  mockClient.callTool.mockResolvedValue(toolResult);

  const result = await handler(request);

  return { result, toolResult };
}

/**
 * Create an MCP protocol error and set up mocks to reject with it.
 * @param handler - The call tool handler
 * @param message - Error message
 * @param code - MCP error code
 * @returns The call tool result cast with content and isError
 */
export async function callToolWithMcpError(
  handler: (request: unknown) => Promise<unknown>,
  message: string,
  code: number,
): Promise<{
  content: Array<{ type: string; text: string }>;
  isError?: boolean;
}> {
  const mcpError = new Error(message) as Error & { code: number };

  mcpError.code = code;

  mockClient.connect.mockResolvedValue(undefined);
  mockClient.callTool.mockRejectedValue(mcpError);

  return (await handler(callToolRequest())) as {
    content: Array<{ type: string; text: string }>;
    isError?: boolean;
  };
}

/**
 * Assert that a response is the setup guidance for a Live that isn't running
 * Producer Pal.
 * @param response - What the bridge returned for the call
 */
export function expectSetupGuidance(response: unknown): void {
  expect(response).toStrictEqual({
    content: [
      {
        type: "text",
        text: expect.stringContaining("Cannot connect to Ableton Live."),
      },
    ],
    isError: true,
  });
  expectBrandedErrorText(
    response as { content: Array<{ type: string; text: string }> },
  );
}

/**
 * Assert that a response is the answer to a call whose connection dropped while
 * the device had it: it may have run, and nothing claims the device is gone.
 * @param response - What the bridge returned for the call
 */
export function expectDroppedMidCall(response: unknown): void {
  expect(response).toStrictEqual({
    content: [
      {
        type: "text",
        text: "Error: the connection to Producer Pal dropped while this call was running. It may still have taken effect: read the current state before trying again.",
      },
    ],
    isError: true,
  });
}

/**
 * Before each test, reset the SDK stand-ins and quiet the console.
 * @param connectFails - Whether the client's connect rejects
 */
export function useBridgeStandIns(connectFails = false): void {
  beforeEach(() => {
    vi.clearAllMocks();
    mockServer.connect.mockResolvedValue(undefined);
    mockServer.sendToolListChanged.mockResolvedValue(undefined);

    if (connectFails) {
      mockClient.connect.mockRejectedValue(new Error("Connection failed"));
    } else {
      mockClient.connect.mockResolvedValue(undefined);
    }

    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });
}
