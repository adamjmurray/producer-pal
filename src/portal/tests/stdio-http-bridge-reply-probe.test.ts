// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A device that accepts the connection and never answers is probed once per
// offline spell, not once per call.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeOfflineDeps } from "../offline/tests/offline-test-helpers.ts";
import { partialModule } from "./helpers/partial-module-test-helpers.ts";
import { StdioHttpBridge } from "../stdio-http-bridge.ts";
import {
  callToolRequest,
  expectSetupGuidance,
  mockClient,
  mockTransport,
  type TestBridge,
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

type OfflineBridge = TestBridge & {
  _answerOffline: (request: unknown) => Promise<unknown>;
  _markOffline: () => void;
};

describe("StdioHttpBridge reply probe", () => {
  const checkReply = vi.fn(() => Promise.resolve("silent" as const));
  let bridge: OfflineBridge;

  /** One offline call, after a failed connect as the call handler does it */
  async function offlineCall(): Promise<unknown> {
    await bridge._ensureHttpConnection().catch(() => {});
    // The transport reports the failed connect, which also asks for a probe.
    (mockTransport as { onerror?: (e: Error) => void }).onerror?.(
      new Error("no reply"),
    );

    return await bridge._answerOffline(callToolRequest("ppal-read-live-set"));
  }

  beforeEach(() => {
    vi.clearAllMocks();
    mockClient.connect.mockReset();
    mockClient.close.mockReset();
    mockClient.close.mockResolvedValue(undefined);
    mockClient.connect.mockRejectedValue(new Error("no reply"));
    bridge = new StdioHttpBridge(
      "http://localhost:3350/mcp",
      {},
      fakeOfflineDeps({ checkReply }),
    ) as unknown as OfflineBridge;
  });

  it("probes once for several offline calls", async () => {
    for (let i = 0; i < 4; i++) {
      expectSetupGuidance(await offlineCall());
    }

    await vi.waitFor(() => expect(checkReply).toHaveBeenCalledTimes(1));
    expect(checkReply).toHaveBeenCalledWith("http://localhost:3350/mcp");
  });

  it("probes again in a new spell, after the device has answered", async () => {
    await offlineCall();
    await offlineCall();
    expect(checkReply).toHaveBeenCalledTimes(1);

    mockClient.connect.mockResolvedValueOnce(undefined);
    await bridge._ensureHttpConnection();
    expect(bridge.isConnected).toBe(true);

    // The device goes away again
    bridge.isConnected = false;
    await offlineCall();
    await offlineCall();

    expect(checkReply).toHaveBeenCalledTimes(2);
  });

  it("doesn't keep a silent result from a healthy connection into the next outage", async () => {
    mockClient.connect.mockResolvedValueOnce(undefined);
    await bridge._ensureHttpConnection();

    // A stream error on a working connection finds the device silent.
    (mockTransport as { onerror?: (e: Error) => void }).onerror?.(
      new Error("stream broke"),
    );
    await vi.waitFor(() => expect(checkReply).toHaveBeenCalledTimes(1));

    // The device then goes away: connected, now not.
    bridge._markOffline();
    await offlineCall();

    expect(checkReply).toHaveBeenCalledTimes(2);
  });

  it("keeps the result when the bridge was already offline", async () => {
    await offlineCall();
    bridge._markOffline();
    await offlineCall();

    expect(checkReply).toHaveBeenCalledTimes(1);
  });
});
