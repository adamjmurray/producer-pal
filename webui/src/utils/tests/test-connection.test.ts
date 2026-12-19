// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { testConnection } from "#webui/utils/test-connection";

describe("testConnection", () => {
  const mockFetch = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("fetch", mockFetch);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function okResponse(): Response {
    return new Response(null, { status: 200 });
  }

  function errorResponse(status: number, statusText: string): Response {
    return new Response(null, { status, statusText });
  }

  describe("validation", () => {
    it("returns error when cloud provider has no API key", async () => {
      const result = await testConnection("anthropic", "");

      expect(result).toStrictEqual({ ok: false, message: "API key required" });
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it("returns error for all cloud providers without key", async () => {
      for (const provider of [
        "anthropic",
        "gemini",
        "openai",
        "mistral",
        "openrouter",
        "vercel",
      ] as const) {
        const result = await testConnection(provider, "");

        expect(result.ok).toBe(false);
        expect(result.message).toBe("API key required");
      }
    });

    it("returns error when unsloth has no API key", async () => {
      const result = await testConnection("unsloth", "");

      expect(result).toStrictEqual({ ok: false, message: "API key required" });
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it("returns error when custom provider has no base URL", async () => {
      const result = await testConnection("custom", "key");

      expect(result).toStrictEqual({ ok: false, message: "Base URL required" });
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it("does not require API key for ollama", async () => {
      mockFetch.mockResolvedValue(okResponse());
      const result = await testConnection("ollama", "");

      expect(result.ok).toBe(true);
    });

    it("does not require API key for lmstudio", async () => {
      mockFetch.mockResolvedValue(okResponse());
      const result = await testConnection("lmstudio", "");

      expect(result.ok).toBe(true);
    });
  });

  describe("provider URLs and headers", () => {
    it("uses correct URL and headers for anthropic", async () => {
      mockFetch.mockResolvedValue(okResponse());
      await testConnection("anthropic", "sk-ant-123");

      const [url, options] = mockFetch.mock.calls[0] as [string, RequestInit];

      expect(url).toBe("https://api.anthropic.com/v1/models");
      expect(options.headers).toStrictEqual({
        "x-api-key": "sk-ant-123",
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true",
      });
    });

    it("uses correct URL for gemini with key in query param", async () => {
      mockFetch.mockResolvedValue(okResponse());
      await testConnection("gemini", "AIza-key");

      const [url, options] = mockFetch.mock.calls[0] as [string, RequestInit];

      expect(url).toBe(
        "https://generativelanguage.googleapis.com/v1beta/models?key=AIza-key",
      );
      expect(options.headers).toStrictEqual({});
    });

    it("uses correct URL and headers for openai", async () => {
      mockFetch.mockResolvedValue(okResponse());
      await testConnection("openai", "sk-openai-123");

      const [url, options] = mockFetch.mock.calls[0] as [string, RequestInit];

      expect(url).toBe("https://api.openai.com/v1/models");
      expect(options.headers).toStrictEqual({
        Authorization: "Bearer sk-openai-123",
      });
    });

    it("uses correct URL and headers for mistral", async () => {
      mockFetch.mockResolvedValue(okResponse());
      await testConnection("mistral", "mistral-key");

      const [url, options] = mockFetch.mock.calls[0] as [string, RequestInit];

      expect(url).toBe("https://api.mistral.ai/v1/models");
      expect(options.headers).toStrictEqual({
        Authorization: "Bearer mistral-key",
      });
    });

    it("uses auth/key endpoint for openrouter", async () => {
      mockFetch.mockResolvedValue(okResponse());
      await testConnection("openrouter", "or-key");

      const [url, options] = mockFetch.mock.calls[0] as [string, RequestInit];

      expect(url).toBe("https://openrouter.ai/api/v1/auth/key");
      expect(options.headers).toStrictEqual({ Authorization: "Bearer or-key" });
    });

    it("uses the credits endpoint for vercel", async () => {
      mockFetch.mockResolvedValue(okResponse());
      await testConnection("vercel", "vc-key");

      const [url, options] = mockFetch.mock.calls[0] as [string, RequestInit];

      expect(url).toBe("https://ai-gateway.vercel.sh/v1/credits");
      expect(options.headers).toStrictEqual({ Authorization: "Bearer vc-key" });
    });

    it("uses default ollama URL", async () => {
      mockFetch.mockResolvedValue(okResponse());
      await testConnection("ollama", "");

      const [url] = mockFetch.mock.calls[0] as [string, RequestInit];

      expect(url).toBe("http://localhost:11434/v1/models");
    });

    it("uses custom ollama URL", async () => {
      mockFetch.mockResolvedValue(okResponse());
      await testConnection("ollama", "", "http://myhost:9999");

      const [url] = mockFetch.mock.calls[0] as [string, RequestInit];

      expect(url).toBe("http://myhost:9999/v1/models");
    });

    it("uses default lmstudio URL", async () => {
      mockFetch.mockResolvedValue(okResponse());
      await testConnection("lmstudio", "");

      const [url] = mockFetch.mock.calls[0] as [string, RequestInit];

      expect(url).toBe("http://localhost:1234/v1/models");
    });

    it("uses custom base URL for custom provider", async () => {
      mockFetch.mockResolvedValue(okResponse());
      await testConnection("custom", "my-key", "https://my-api.com/v1");

      const [url, options] = mockFetch.mock.calls[0] as [string, RequestInit];

      expect(url).toBe("https://my-api.com/v1/models");
      expect(options.headers).toStrictEqual({ Authorization: "Bearer my-key" });
    });

    it("sends no auth header for custom provider without key", async () => {
      mockFetch.mockResolvedValue(okResponse());
      await testConnection("custom", "", "https://my-api.com/v1");

      const [, options] = mockFetch.mock.calls[0] as [string, RequestInit];

      expect(options.headers).toStrictEqual({});
    });
  });

  describe("custom provider on this computer", () => {
    beforeEach(() => {
      vi.stubGlobal("window", {
        location: {
          origin: "http://localhost:3350",
          hostname: "localhost",
          port: "3350",
          protocol: "http:",
        },
      });
    });

    it("calls the server directly from a page opened over the LAN", async () => {
      vi.stubGlobal("window", {
        location: {
          origin: "http://192.168.1.20:3350",
          hostname: "192.168.1.20",
          port: "3350",
          protocol: "http:",
        },
      });
      mockFetch.mockResolvedValue(okResponse());
      await testConnection("custom", "", "http://localhost:8000/v1");

      const [url] = mockFetch.mock.calls[0] as [string, RequestInit];

      expect(url).toBe("http://localhost:8000/v1/models");
    });

    // Unsloth refuses the page's origin, so it's proxied at its default URL too.
    it.each([
      ["custom", "http://127.0.0.1:8000/v1", "http://127.0.0.1:8000/v1/models"],
      ["unsloth", undefined, "http://localhost:8888/v1/models"],
    ] as const)(
      "tests %s through the local model proxy",
      async (provider, baseUrl, target) => {
        mockFetch.mockResolvedValue(okResponse());
        const result = await testConnection(provider, "my-key", baseUrl);

        const [url, options] = mockFetch.mock.calls[0] as [string, RequestInit];
        const headers = options.headers as Headers;

        expect(result.ok).toBe(true);
        expect(url).toBe("http://localhost:3350/local-model-proxy");
        expect(headers.get("x-local-model-url")).toBe(target);
        expect(headers.get("authorization")).toBe("Bearer my-key");
      },
    );

    it("shows why the proxy couldn't reach the server", async () => {
      mockFetch.mockResolvedValue(
        Response.json(
          { error: { message: "Couldn't reach the local model server." } },
          { status: 502, headers: { "x-producer-pal-proxy-error": "true" } },
        ),
      );
      const result = await testConnection(
        "custom",
        "",
        "http://127.0.0.1:8000/v1",
      );

      expect(result).toStrictEqual({
        ok: false,
        message: "Couldn't reach the local model server.",
      });
    });

    it("falls back to the status for a proxy error with no message", async () => {
      mockFetch.mockResolvedValue(
        new Response("nope", {
          status: 403,
          statusText: "Forbidden",
          headers: { "x-producer-pal-proxy-error": "true" },
        }),
      );
      const result = await testConnection(
        "custom",
        "",
        "http://127.0.0.1:8000/v1",
      );

      expect(result).toStrictEqual({
        ok: false,
        message: "Error: 403 Forbidden",
      });
    });

    it("still reports a rejected key from the model server", async () => {
      mockFetch.mockResolvedValue(errorResponse(401, "Unauthorized"));
      const result = await testConnection(
        "custom",
        "bad",
        "http://127.0.0.1:8000/v1",
      );

      expect(result).toStrictEqual({ ok: false, message: "Invalid API key" });
    });

    it("calls lmstudio and ollama directly", async () => {
      mockFetch.mockResolvedValue(okResponse());
      await testConnection("lmstudio", "", "http://127.0.0.1:1234");
      await testConnection("ollama", "", "http://127.0.0.1:11434");

      expect(mockFetch.mock.calls.map((call) => call[0])).toStrictEqual([
        "http://127.0.0.1:1234/v1/models",
        "http://127.0.0.1:11434/v1/models",
      ]);
    });
  });

  describe("response handling", () => {
    it("returns success on 200", async () => {
      mockFetch.mockResolvedValue(okResponse());
      const result = await testConnection("openai", "key");

      expect(result).toStrictEqual({ ok: true, message: "Connected" });
    });

    it("returns invalid API key on 401", async () => {
      mockFetch.mockResolvedValue(errorResponse(401, "Unauthorized"));
      const result = await testConnection("openai", "bad-key");

      expect(result).toStrictEqual({ ok: false, message: "Invalid API key" });
    });

    it("returns invalid API key on 403", async () => {
      mockFetch.mockResolvedValue(errorResponse(403, "Forbidden"));
      const result = await testConnection("openai", "bad-key");

      expect(result).toStrictEqual({ ok: false, message: "Invalid API key" });
    });

    it("returns status on other HTTP errors", async () => {
      mockFetch.mockResolvedValue(errorResponse(500, "Internal Server Error"));
      const result = await testConnection("openai", "key");

      expect(result).toStrictEqual({
        ok: false,
        message: "Error: 500 Internal Server Error",
      });
    });

    it("returns cannot reach server on network error", async () => {
      mockFetch.mockRejectedValue(new TypeError("Failed to fetch"));
      const result = await testConnection("openai", "key");

      expect(result).toStrictEqual({
        ok: false,
        message: "Cannot reach server",
      });
    });

    it("returns timeout message on abort", async () => {
      mockFetch.mockRejectedValue(new DOMException("Aborted", "AbortError"));
      const result = await testConnection("openai", "key");

      expect(result).toStrictEqual({
        ok: false,
        message: "Connection timed out",
      });
    });
  });

  describe("abort signal", () => {
    it("passes abort signal to fetch", async () => {
      mockFetch.mockResolvedValue(okResponse());
      await testConnection("openai", "key");

      const [, options] = mockFetch.mock.calls[0] as [string, RequestInit];

      expect(options.signal).toBeInstanceOf(AbortSignal);
    });
  });
});
