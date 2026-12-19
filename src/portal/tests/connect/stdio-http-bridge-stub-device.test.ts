// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// The bridge's call handler against stub devices on real ports: one that
// accepts and never answers, one that answers slowly, one that isn't there.

import http from "node:http";
import { type AddressInfo } from "node:net";
import { CallToolRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { afterEach, describe, expect, it, vi, type Mock } from "vitest";
import { fakeDevice } from "../../device/tests/check-reply-test-helpers.ts";
import { fakeOfflineDeps } from "../../offline/tests/offline-test-helpers.ts";
import { partialModule } from "../helpers/partial-module-test-helpers.ts";
import { type ConnectWaits } from "../../device/connect-waits.ts";
import { StdioHttpBridge } from "../../stdio-http-bridge.ts";
import {
  callToolRequest,
  expectSetupGuidance,
  mockServer,
  type TestBridge,
} from "../helpers/stdio-http-bridge-test-helpers.ts";

vi.mock(import("@modelcontextprotocol/sdk/server/index.js"), () =>
  partialModule({
    Server: vi.fn(function () {
      return mockServer;
    }),
  }),
);

vi.mock(import("@modelcontextprotocol/sdk/server/stdio.js"), () =>
  partialModule({
    StdioServerTransport: vi.fn(function () {
      return {};
    }),
  }),
);

// Small, so the tests run in well under a second each.
const WAITS: ConnectWaits = {
  localMs: 200,
  remoteMs: 600,
  silentMs: 40,
  backgroundMs: 5000,
};
const TOOL_REPLY = { content: [{ type: "text", text: "from the device" }] };

interface StubDevice {
  url: string;
  initializes: () => number;
  close: () => Promise<void>;
}

/**
 * A device that answers `initialize` after a delay and every tool call at once.
 * @param delayMs - How long `initialize` takes
 * @returns The stub
 */
async function slowDevice(delayMs: number): Promise<StubDevice> {
  let initializes = 0;
  const server = http.createServer((req, res) => {
    // The client's optional GET (event stream) and DELETE (close) get a refusal.
    if (req.method !== "POST") {
      res.writeHead(405).end();

      return;
    }

    let body = "";

    req.on("data", (chunk: Buffer) => (body += chunk.toString()));
    req.on("end", () => {
      const message = JSON.parse(body) as { id?: number; method: string };

      const reply = (result: object, after = 0): void => {
        setTimeout(() => {
          res.setHeader("content-type", "application/json");
          res.end(JSON.stringify({ jsonrpc: "2.0", id: message.id, result }));
        }, after);
      };

      if (message.method === "initialize") {
        initializes++;
        reply(
          {
            protocolVersion: "2025-03-26",
            capabilities: { tools: {} },
            serverInfo: { name: "stub", version: "1" },
          },
          delayMs,
        );
      } else if (message.id == null) {
        res.writeHead(202).end();
      } else {
        reply(TOOL_REPLY);
      }
    });
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));

  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`,
    initializes: () => initializes,
    close: async () => {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

describe("StdioHttpBridge against stub devices", () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0)) {
      await cleanup();
    }
  });

  /**
   * @param url - The device's MCP URL
   * @param probe - What the reply probe finds
   * @param waits - The connect waits
   * @returns A timed call of the bridge's tool-call handler
   */
  async function handlerFor(
    url: string,
    probe: "silent" | "other" = "other",
    waits: ConnectWaits = WAITS,
  ): Promise<{
    call: () => Promise<{ result: unknown; ms: number }>;
  }> {
    vi.clearAllMocks();
    mockServer.connect.mockResolvedValue(undefined);

    const bridge = new StdioHttpBridge(
      url,
      {},
      fakeOfflineDeps({ checkReply: () => Promise.resolve(probe) }),
      waits,
    );

    await bridge.start();
    cleanups.push(() => bridge.stop());

    const handler = (mockServer.setRequestHandler as Mock).mock.calls.find(
      (c: unknown[]) => c[0] === CallToolRequestSchema,
    )?.[1] as (request: unknown) => Promise<unknown>;

    return {
      call: async () => {
        const started = performance.now();
        const result = await handler(callToolRequest("ppal-read-live-set"));

        return { result, ms: performance.now() - started };
      },
    };
  }

  it("answers a silent device with the offline guidance within the wait", async () => {
    const device = await fakeDevice("silent");

    cleanups.push(device.close);

    const { call } = await handlerFor(device.url);
    const { result, ms } = await call();

    expectSetupGuidance(result);
    expect(ms).toBeGreaterThanOrEqual(WAITS.localMs - 20);
    expect(ms).toBeLessThan(WAITS.backgroundMs / 2);
  });

  it("answers a later call to a silent device faster once it was found silent", async () => {
    const device = await fakeDevice("silent");

    cleanups.push(device.close);

    const { call } = await handlerFor(device.url, "silent");

    const first = await call();
    const later = await call();

    expectSetupGuidance(later.result);
    // First waited the full local wait, this one only the short one.
    expect(later.ms).toBeLessThan(first.ms);
  });

  it("gives a slow device's first call the offline guidance, then connects it for the next", async () => {
    const device = await slowDevice(WAITS.localMs * 2);

    cleanups.push(device.close);

    const { call } = await handlerFor(device.url);

    const first = await call();

    expectSetupGuidance(first.result);

    // The connect goes on; once it lands the next call is answered by the device.
    await vi.waitFor(async () => {
      const next = await call();

      expect(next.result).toStrictEqual(TOOL_REPLY);
    });
    expect(device.initializes()).toBe(1);
  });

  it("answers at once when nothing is listening", async () => {
    const device = await fakeDevice("silent");
    const { url } = device;

    await device.close();

    // A wait this long can't be what ended the call.
    const { call } = await handlerFor(url, "other", {
      ...WAITS,
      localMs: 4000,
    });
    const { result, ms } = await call();

    expectSetupGuidance(result);
    expect(ms).toBeLessThan(2000);
  });

  it("lets a setup call replace the connect a silent device left running, on the real client", async () => {
    const device = await fakeDevice("silent");

    cleanups.push(device.close);

    const bridge = new StdioHttpBridge(
      device.url,
      {},
      fakeOfflineDeps(),
      WAITS,
    ) as unknown as TestBridge;

    cleanups.push(() => bridge.stop());

    await expect(bridge._ensureHttpConnection()).rejects.toThrow("Timed out");

    const started = performance.now();

    // Its own limit, not "Timed out": it began its own connect, and that ended.
    await expect(bridge._ensureHttpConnection(150)).rejects.toThrow(
      "Failed to connect",
    );
    expect(performance.now() - started).toBeLessThan(1000);
    expect(bridge.httpClient).toBeNull();
  });
});
