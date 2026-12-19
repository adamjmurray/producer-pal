// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  detectLocalServer,
  localServerCall,
} from "#webui/chat/sdk/provider/local-model/context-size/local-server-request";
import { stubServer } from "#webui/chat/sdk/provider/local-model/context-size/tests/local-server-test-helpers";

const ROOT = "http://localhost:11434";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("localServerCall", () => {
  const call = localServerCall("Ollama", ROOT);

  it("reports an unreachable server", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed");
      }),
    );

    await expect(call("/x")).rejects.toThrow(
      `Can't reach Ollama at ${ROOT}: fetch failed`,
    );
  });

  it("includes the underlying cause code when there is one", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed", {
          cause: Object.assign(new Error("connect"), { code: "ECONNREFUSED" }),
        });
      }),
    );

    await expect(call("/x")).rejects.toThrow(
      `Can't reach Ollama at ${ROOT}: fetch failed (ECONNREFUSED)`,
    );
  });

  it("reports a timeout, with the limit asked for", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new DOMException("timed out", "TimeoutError");
      }),
    );

    await expect(call("/x")).rejects.toThrow(
      `Ollama at ${ROOT} didn't answer /x within 10s.`,
    );
    await expect(call("/x", undefined, 60_000)).rejects.toThrow("within 60s.");
  });

  it("reports a thrown non-Error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject("down")),
    );

    await expect(localServerCall("LM Studio", ROOT)("/x")).rejects.toThrow(
      `Can't reach LM Studio at ${ROOT}: down`,
    );
  });

  it("posts JSON and parses an object reply", async () => {
    const fetchMock = vi.fn(
      async (_url: string, _init?: RequestInit) =>
        new Response('{"a":1}', { status: 200 }),
    );

    vi.stubGlobal("fetch", fetchMock);

    await expect(call("/x", { b: 2 })).resolves.toStrictEqual({
      ok: true,
      json: { a: 1 },
      text: '{"a":1}',
      error: '{"a":1}',
    });
    expect(fetchMock.mock.calls[0]?.[1]).toStrictEqual(
      expect.objectContaining({ method: "POST", body: '{"b":2}' }),
    );
  });

  it("leaves json undefined for a body that isn't an object", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("42", { status: 200 })),
    );

    await expect(call("/x")).resolves.toStrictEqual(
      expect.objectContaining({ json: undefined }),
    );
  });

  it.each([
    ["Ollama's string error", 400, '{"error":"nope"}', "nope"],
    [
      "LM Studio's nested error",
      500,
      '{"error":{"type":"x","message":"out of memory"}}',
      "out of memory",
    ],
    ["a body that isn't JSON", 500, " boom\n", "boom"],
    ["an empty body", 500, "", "no details"],
    [
      "an error with no message",
      500,
      '{"error":{"type":"x"}}',
      '{"error":{"type":"x"}}',
    ],
  ])("reads the error from %s", async (_label, status, body, error) => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(body, { status })),
    );

    await expect(call("/x")).resolves.toStrictEqual(
      expect.objectContaining({ ok: false, error }),
    );
  });
});

describe("detectLocalServer", () => {
  it("recognizes Ollama by /api/version", async () => {
    stubServer({ "/api/version": { body: { version: "0.40.17" } } });

    await expect(detectLocalServer(ROOT)).resolves.toBe("ollama");
  });

  it("recognizes LM Studio by its model list", async () => {
    stubServer({ "/api/v1/models": { body: { models: [] } } });

    await expect(detectLocalServer(ROOT)).resolves.toBe("lmstudio");
  });

  it("refuses a version reply with no version", async () => {
    stubServer({ "/api/version": { body: { other: 1 } } });

    await expect(detectLocalServer(ROOT)).rejects.toThrow(
      `The server at ${ROOT} is neither Ollama (/api/version) nor LM Studio (/api/v1/models).`,
    );
  });

  it("refuses a server that is neither", async () => {
    stubServer({ "/api/v1/models": { body: { data: [] } } });

    await expect(detectLocalServer(ROOT)).rejects.toThrow("neither Ollama");
  });

  it("reports an unreachable server", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed");
      }),
    );

    await expect(detectLocalServer(ROOT)).rejects.toThrow(
      "Can't reach the local server",
    );
  });
});
