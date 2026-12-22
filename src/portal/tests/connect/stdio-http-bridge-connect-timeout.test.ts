// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A setup call's connect ends at the limit it passes. Any other call stops
// waiting at the connect wait while its connect runs on in the background.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { partialModule } from "../helpers/partial-module-test-helpers.ts";
import { CONNECT_WAITS } from "../../device/connect-waits.ts";
import { StdioHttpBridge } from "../../stdio-http-bridge.ts";
import {
  dropQueuedClientCalls,
  hangUntilClosed,
  holdNextConnect,
  mockClient,
  mockTransport,
  resetClientToConnect,
  type TestBridge,
} from "../helpers/stdio-http-bridge-test-helpers.ts";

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

describe("StdioHttpBridge connect time limit", () => {
  let bridge: TestBridge;

  beforeEach(() => {
    vi.useFakeTimers();
    resetClientToConnect();
    bridge = new StdioHttpBridge(
      "http://localhost:3350/mcp",
    ) as unknown as TestBridge;
  });

  afterEach(() => {
    // Drop anything a failed test left queued
    dropQueuedClientCalls();
    vi.useRealTimers();
  });

  it("gives a connect with no limit of its own the background limit", async () => {
    await bridge._ensureHttpConnection();

    expect(mockClient.connect).toHaveBeenCalledWith(mockTransport, {
      timeout: CONNECT_WAITS.backgroundMs,
    });
  });

  it("passes the limit to the client's initialize request", async () => {
    await bridge._ensureHttpConnection(5000);

    expect(mockClient.connect).toHaveBeenCalledWith(mockTransport, {
      timeout: 5000,
    });
    expect(bridge.isConnected).toBe(true);
  });

  it("closes a connect that is still stuck when the limit passes, then connects again cleanly", async () => {
    hangUntilClosed();

    const first = bridge._ensureHttpConnection(5000).catch((e: unknown) => e);

    await vi.advanceTimersByTimeAsync(5000);

    expect(String(await first)).toContain("Failed to connect");

    expect(bridge.isConnected).toBe(false);
    expect(bridge.httpClient).toBeNull();

    await bridge._ensureHttpConnection(5000);

    expect(bridge.isConnected).toBe(true);
    expect(mockClient.connect).toHaveBeenCalledTimes(2);
  });

  it("still fails, and can connect again, when every close of the stuck client fails", async () => {
    hangUntilClosed(true);

    const first = bridge._ensureHttpConnection(5000).catch((e: unknown) => e);

    await vi.advanceTimersByTimeAsync(5000);

    expect(String(await first)).toContain("Failed to connect");
    expect(bridge.httpClient).toBeNull();
    expect(mockClient.close).toHaveBeenCalledTimes(2);

    await bridge._ensureHttpConnection(5000);

    expect(bridge.isConnected).toBe(true);
  });

  it("stops a caller that joins a longer connect at its own limit, without cutting that connect short", async () => {
    const finish = holdNextConnect();

    const first = bridge._ensureHttpConnection(10_000);
    const joiner = bridge._ensureHttpConnection(2000);
    const timedOut = joiner.catch((e: unknown) => e);

    await vi.advanceTimersByTimeAsync(2000);

    expect(String(await timedOut)).toContain("Timed out after 2000 ms");

    expect(bridge.isConnected).toBe(false);

    finish();
    await first;

    expect(bridge.isConnected).toBe(true);
    expect(mockClient.connect).toHaveBeenCalledTimes(1);
  });

  it("lets a joiner share the connect when it finishes in time", async () => {
    const finish = holdNextConnect();

    const first = bridge._ensureHttpConnection(10_000);
    const joiner = bridge._ensureHttpConnection(2000);

    finish();
    await Promise.all([first, joiner]);

    expect(mockClient.connect).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  /** A tool call gives up waiting; its connect goes on in the background. */
  async function leaveConnectInBackground(): Promise<void> {
    const toolCall = bridge._ensureHttpConnection().catch((e: unknown) => e);

    await vi.advanceTimersByTimeAsync(CONNECT_WAITS.localMs);
    expect(String(await toolCall)).toContain("Timed out");
  }

  it("takes over a background connect that finishes while it is being replaced", async () => {
    const finish = holdNextConnect();

    await leaveConnectInBackground();

    const setupCall = bridge._ensureHttpConnection(5000);

    // The old connect ends in the middle of the abort.
    await vi.advanceTimersByTimeAsync(0);
    finish();
    await setupCall;

    expect(bridge.isConnected).toBe(true);
    expect(mockClient.connect).toHaveBeenCalledTimes(1);
  });

  it("doesn't count a client that is still connecting as connected when it can't be closed", async () => {
    holdNextConnect();
    mockClient.close.mockReturnValue(new Promise(() => {}));

    await leaveConnectInBackground();

    const setupCall = bridge
      ._ensureHttpConnection(3000)
      .catch((e: unknown) => e);

    // The abort takes the whole limit; the joined connect gets 1 ms more.
    await vi.advanceTimersByTimeAsync(3001);

    expect(String(await setupCall)).toContain("Timed out");
    expect(bridge.isConnected).toBe(false);
  });
});
