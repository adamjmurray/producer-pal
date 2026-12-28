// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from "vitest";
import { type FakeDevice, fakeDevice } from "./check-reply-test-helpers.ts";
import { createDeviceClient } from "../device-client.ts";

// The real MCP client against a raw TCP server: what matters here is how the
// SDK and Node's fetch react to a damaged reply.
describe("createDeviceClient", () => {
  let device: FakeDevice | undefined;

  afterEach(async () => {
    await device?.close();
    device = undefined;
  });

  it("fails a connect at once when the reply arrives damaged", async () => {
    device = await fakeDevice("altered");

    const { client, transport } = createDeviceClient(new URL(device.url), {});
    const started = Date.now();

    await expect(
      client.connect(transport, { timeout: 30_000 }),
    ).rejects.toThrow("Connection closed");
    expect(Date.now() - started).toBeLessThan(5000);
  });

  it("sends the portal's settings as request headers", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("stop here"));
    const { client, transport } = createDeviceClient(
      new URL("http://127.0.0.1:3350/mcp"),
      { smallModelMode: true },
      () => Promise.resolve(false),
    );

    await expect(client.connect(transport)).rejects.toThrow("stop here");

    const headers = new Headers(fetchSpy.mock.calls[0]?.[1]?.headers);

    expect(headers.get("x-producer-pal-small-model-mode")).toBe("true");
    fetchSpy.mockRestore();
  });

  it("sends calls made together one after the other", async () => {
    const answers: (() => void)[] = [];
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(
      () =>
        new Promise((resolve) => {
          answers.push(() => resolve(new Response(null, { status: 202 })));
        }),
    );
    const { transport } = createDeviceClient(
      new URL("http://127.0.0.1:3350/mcp"),
      {},
    );
    const notify = (method: string): Promise<void> =>
      transport.send({ jsonrpc: "2.0", method });

    await transport.start();

    const sent = [notify("first"), notify("second")];

    await vi.waitFor(() => expect(answers).toHaveLength(1));
    answers[0]?.();
    await vi.waitFor(() => expect(answers).toHaveLength(2));
    answers[1]?.();
    await Promise.all(sent);

    expect(
      fetchSpy.mock.calls.map(
        ([, init]) =>
          (JSON.parse(init?.body as string) as { method: string }).method,
      ),
    ).toStrictEqual(["first", "second"]);
    fetchSpy.mockRestore();
  });

  it("closes the client on a damaged reply even when closing fails", async () => {
    const { client, transport } = createDeviceClient(
      new URL("http://127.0.0.1:3350/mcp"),
      {},
      () => Promise.resolve(true),
    );
    const close = vi
      .spyOn(client, "close")
      .mockRejectedValue(new Error("already closed"));

    transport.onerror?.(new Error("stream broke"));

    await vi.waitFor(() => expect(close).toHaveBeenCalledTimes(1));
  });

  it("checks once, and leaves the client open when the reply was not damaged", async () => {
    const replyAltered = vi.fn(() => Promise.resolve(false));
    const { client, transport } = createDeviceClient(
      new URL("http://127.0.0.1:3350/mcp"),
      {},
      replyAltered,
    );
    const close = vi.spyOn(client, "close");

    transport.onerror?.(new Error("stream broke"));
    transport.onerror?.(new Error("stream broke again"));
    await vi.waitFor(() => expect(replyAltered).toHaveBeenCalledTimes(1));

    expect(replyAltered).toHaveBeenCalledWith("http://127.0.0.1:3350/mcp");
    expect(close).not.toHaveBeenCalled();
  });
});
