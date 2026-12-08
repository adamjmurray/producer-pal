// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A call waits only so long for the device to connect, and its connect keeps
// going in the background so a slow device is connected for the next call.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeOfflineDeps } from "../../offline/tests/offline-test-helpers.ts";
import { partialModule } from "../helpers/partial-module-test-helpers.ts";
import { type ReplyCheck } from "../../device/check-reply.ts";
import { CONNECT_WAITS } from "../../device/connect-waits.ts";
import { StdioHttpBridge } from "../../stdio-http-bridge.ts";
import {
  hangUntilClosed,
  holdNextConnect,
  mockClient,
  mockTransport,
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

const { localMs, remoteMs, silentMs, backgroundMs } = CONNECT_WAITS;

type WaitBridge = TestBridge & {
  replyProbe: { altered: () => Promise<boolean> };
};

/**
 * @param url - The device's MCP URL
 * @param silent - Whether the reply probe finds the device silent
 * @returns A bridge on that URL
 */
function bridgeAt(url: string, silent = false): WaitBridge {
  return new StdioHttpBridge(
    url,
    {},
    fakeOfflineDeps({
      checkReply: vi.fn(() =>
        Promise.resolve<ReplyCheck>(silent ? "silent" : "other"),
      ),
    }),
  ) as unknown as WaitBridge;
}

/**
 * Run a connect attempt to its end and report how it ended.
 * @param attempt - The attempt
 * @returns The error message, or "connected"
 */
async function outcome(attempt: Promise<void>): Promise<string> {
  return await attempt.then(
    () => "connected",
    (error: Error) => error.message,
  );
}

describe("StdioHttpBridge connect wait", () => {
  let bridge: WaitBridge;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    mockClient.connect.mockReset();
    mockClient.close.mockReset();
    mockClient.connect.mockResolvedValue(undefined);
    mockClient.close.mockResolvedValue(undefined);
    bridge = bridgeAt("http://localhost:3350/mcp");
  });

  afterEach(() => {
    mockClient.connect.mockReset();
    mockClient.close.mockReset();
    vi.useRealTimers();
  });

  it("stops a call waiting on a device on this computer after the local wait", async () => {
    holdNextConnect();

    const call = outcome(bridge._ensureHttpConnection());

    await vi.advanceTimersByTimeAsync(localMs - 1);
    expect(bridge.isConnected).toBe(false);
    await vi.advanceTimersByTimeAsync(1);

    expect(await call).toBe(`Timed out after ${localMs} ms`);
  });

  it("waits longer for a device on another computer", async () => {
    const remote = bridgeAt("http://192.168.1.20:3350/mcp");

    holdNextConnect();

    let ended = false;
    const call = outcome(remote._ensureHttpConnection()).then((message) => {
      ended = true;

      return message;
    });

    await vi.advanceTimersByTimeAsync(remoteMs - 1);
    expect(ended).toBe(false);
    await vi.advanceTimersByTimeAsync(1);

    expect(await call).toBe(`Timed out after ${remoteMs} ms`);
  });

  it("connects a slow device in the background, for the next call", async () => {
    const finish = holdNextConnect();
    const first = outcome(bridge._ensureHttpConnection());

    await vi.advanceTimersByTimeAsync(localMs);
    expect(await first).toContain("Timed out");

    await vi.advanceTimersByTimeAsync(2000);
    finish();
    await vi.advanceTimersByTimeAsync(0);

    expect(bridge.isConnected).toBe(true);
    expect(bridge.httpClient).toBe(mockClient);

    await bridge._ensureHttpConnection();

    expect(mockClient.connect).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("joins the connect still running for a call that gave up, never a second one", async () => {
    const finish = holdNextConnect();
    const first = outcome(bridge._ensureHttpConnection());

    await vi.advanceTimersByTimeAsync(localMs);
    await first;

    const second = outcome(bridge._ensureHttpConnection());

    finish();

    expect(await second).toBe("connected");
    expect(mockClient.connect).toHaveBeenCalledTimes(1);
  });

  it("ends a connect left running at the background limit, then connects afresh", async () => {
    hangUntilClosed();

    const first = outcome(bridge._ensureHttpConnection());

    await vi.advanceTimersByTimeAsync(localMs);
    await first;
    await vi.advanceTimersByTimeAsync(backgroundMs - localMs);

    expect(mockClient.close).toHaveBeenCalled();
    expect(bridge.httpClient).toBeNull();

    await bridge._ensureHttpConnection();

    expect(bridge.isConnected).toBe(true);
    expect(mockClient.connect).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("fails quietly when the connect of a call that gave up fails later", async () => {
    let fail: (error: Error) => void = () => {};

    mockClient.connect.mockImplementationOnce(
      () => new Promise<void>((_resolve, reject) => (fail = reject)),
    );

    const first = outcome(bridge._ensureHttpConnection());

    await vi.advanceTimersByTimeAsync(localMs);
    await first;
    fail(new Error("refused"));
    await vi.advanceTimersByTimeAsync(0);

    expect(bridge.isConnected).toBe(false);
    expect(bridge.httpClient).toBeNull();

    await bridge._ensureHttpConnection();

    expect(bridge.isConnected).toBe(true);
    expect(mockClient.connect).toHaveBeenCalledTimes(2);
  });

  describe("once the device was found silent this outage", () => {
    it("waits only the short silent wait", async () => {
      const silentBridge = bridgeAt("http://localhost:3350/mcp", true);

      await silentBridge.replyProbe.altered();
      hangUntilClosed();

      const call = outcome(silentBridge._ensureHttpConnection());

      await vi.advanceTimersByTimeAsync(silentMs);

      expect(await call).toBe(`Timed out after ${silentMs} ms`);
    });

    it("still notices a device that is back: its connect finishes inside the short wait", async () => {
      const silentBridge = bridgeAt("http://localhost:3350/mcp", true);

      await silentBridge.replyProbe.altered();

      await silentBridge._ensureHttpConnection();

      expect(silentBridge.isConnected).toBe(true);
    });

    it("goes back to the full wait once the device has connected and dropped", async () => {
      const silentBridge = bridgeAt("http://localhost:3350/mcp", true);

      await silentBridge.replyProbe.altered();
      await silentBridge._ensureHttpConnection();

      (silentBridge as unknown as { _markOffline: () => void })._markOffline();
      holdNextConnect();

      let ended = false;
      const call = outcome(silentBridge._ensureHttpConnection()).then(() => {
        ended = true;
      });

      await vi.advanceTimersByTimeAsync(silentMs);
      expect(ended).toBe(false);
      await vi.advanceTimersByTimeAsync(localMs - silentMs);
      await call;

      expect(ended).toBe(true);
    });
  });

  describe("a setup call with its own limit", () => {
    it("replaces a background connect instead of waiting behind it", async () => {
      hangUntilClosed();

      const first = outcome(bridge._ensureHttpConnection());

      await vi.advanceTimersByTimeAsync(localMs);
      await first;

      await bridge._ensureHttpConnection(8000);

      expect(bridge.isConnected).toBe(true);
      expect(mockClient.connect).toHaveBeenCalledTimes(2);
      expect(mockClient.connect).toHaveBeenLastCalledWith(mockTransport, {
        timeout: 8000,
      });
      expect(vi.getTimerCount()).toBe(0);
    });

    it("stops waiting at its own limit when the background connect can't be closed yet", async () => {
      await bridge._ensureHttpConnection();
      (bridge as unknown as { _markOffline: () => void })._markOffline();

      // The old client has a call in flight, so the next connect sits in
      // retiring it, with no client of its own to close.
      (
        bridge as unknown as { inFlight: { retire: () => Promise<void> } }
      ).inFlight.retire = () => new Promise<void>(() => {});

      const first = outcome(bridge._ensureHttpConnection());

      await vi.advanceTimersByTimeAsync(localMs);
      await first;

      const setup = outcome(bridge._ensureHttpConnection(3000));

      // The abort used the whole limit; only the 1 ms floor is left to join.
      await vi.advanceTimersByTimeAsync(3001);

      expect(await setup).toContain("Timed out");
      expect(mockClient.connect).toHaveBeenCalledTimes(1);
      expect(vi.getTimerCount()).toBe(0);
    });

    it("keeps its own limit and leaves a connect it started alone", async () => {
      hangUntilClosed();

      const first = outcome(bridge._ensureHttpConnection(3000));
      const joiner = outcome(bridge._ensureHttpConnection(1000));

      await vi.advanceTimersByTimeAsync(1000);
      expect(await joiner).toBe("Timed out after 1000 ms");
      await vi.advanceTimersByTimeAsync(2000);

      expect(await first).toContain("Failed to connect");
      expect(mockClient.connect).toHaveBeenCalledTimes(1);
    });
  });
});
