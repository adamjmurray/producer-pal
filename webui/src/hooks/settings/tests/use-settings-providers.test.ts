// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * @vitest-environment happy-dom
 * @returns {any} - Hook return value
 */
import { renderHook, act, waitFor } from "@testing-library/preact";
import { beforeEach, describe, expect, it } from "vitest";
import { useSettings } from "#webui/hooks/settings/use-settings";

describe("useSettings - provider-specific settings", () => {
  beforeEach(() => {
    localStorage.clear();
  });
  describe("setThinking for all providers", () => {
    it.each([
      ["anthropic", "Max"],
      ["mistral", "Max"],
      ["openrouter", "Off"],
      ["lmstudio", "Off"],
      ["ollama", "Max"],
      ["custom", "Off"],
    ] as const)("sets thinking for %s provider", async (provider, thinking) => {
      const { result } = renderHook(() => useSettings());

      await act(() => {
        result.current.setProvider(provider);
      });
      await act(() => {
        result.current.setThinking(thinking);
      });
      expect(result.current.thinking).toBe(thinking);
    });
  });
  describe("setBaseUrl", () => {
    it("setBaseUrl is undefined for non-baseUrl providers", async () => {
      const { result } = renderHook(() => useSettings());

      await act(() => {
        result.current.setProvider("openai");
      });
      expect(result.current.setBaseUrl).toBeUndefined();
    });
  });
  describe("setBaseUrl for local providers", () => {
    it.each([
      ["lmstudio", "http://192.168.1.100:1234/v1"],
      ["ollama", "http://192.168.1.100:11434/v1"],
    ] as const)("sets baseUrl for %s provider", async (provider, url) => {
      const { result } = renderHook(() => useSettings());

      await act(() => {
        result.current.setProvider(provider);
      });
      await act(() => {
        result.current.setBaseUrl!(url);
      });
      expect(result.current.baseUrl).toBe(url);
    });
  });
  describe("setApiKey and setModel for additional providers", () => {
    it.each([
      ["anthropic", "anthropic-key", "claude-sonnet-4-6"],
      ["ollama", "ollama-key", "llama2"],
      ["mistral", "mistral-key", "mistral-large"],
      ["openrouter", "openrouter-key", "anthropic/claude-3"],
      ["lmstudio", "lmstudio-key", "local-model"],
      ["custom", "custom-key", "custom-model"],
    ] as const)(
      "sets apiKey and model for %s",
      async (provider, apiKey, model) => {
        const { result } = renderHook(() => useSettings());

        await act(() => {
          result.current.setProvider(provider);
        });
        await act(() => {
          result.current.setApiKey(apiKey);
          result.current.setModel(model);
        });
        expect(result.current.apiKey).toBe(apiKey);
        expect(result.current.model).toBe(model);
      },
    );
  });
  describe("getProviderConnection", () => {
    it("returns a provider's stored key + baseUrl regardless of the active provider", async () => {
      const { result } = renderHook(() => useSettings());

      await act(() => {
        result.current.setProvider("anthropic");
      });
      await act(() => {
        result.current.setApiKey("anthropic-key");
      });
      await act(() => {
        result.current.setProvider("ollama");
      });
      await act(() => {
        result.current.setBaseUrl!("http://192.168.1.50:11434/v1");
      });
      // Switch the active provider away — getProviderConnection must still read
      // the other providers' stored connections.
      await act(() => {
        result.current.setProvider("gemini");
      });

      expect(result.current.getProviderConnection("anthropic")).toStrictEqual({
        apiKey: "anthropic-key",
        baseUrl: undefined,
      });
      expect(result.current.getProviderConnection("ollama").baseUrl).toBe(
        "http://192.168.1.50:11434/v1",
      );
    });
  });
  describe("context sizes", () => {
    it("records a size per model, and clears it", async () => {
      const { result } = renderHook(() => useSettings());

      await act(() => {
        result.current.setProvider("ollama");
      });
      expect(result.current.contextLengths).toBeUndefined();

      await act(() => {
        result.current.setContextLength!("qwen3", 65536);
        result.current.setContextLength!("llama", 8192);
      });
      expect(result.current.contextLengths).toStrictEqual({
        qwen3: 65536,
        llama: 8192,
      });

      await act(() => {
        result.current.setContextLength!("qwen3", undefined);
      });
      expect(result.current.contextLengths).toStrictEqual({ llama: 8192 });

      await act(() => {
        result.current.setContextLength!("llama", undefined);
      });
      expect(result.current.contextLengths).toBeUndefined();
    });

    it("keeps each provider's sizes apart", async () => {
      const { result } = renderHook(() => useSettings());

      await act(() => {
        result.current.setProvider("ollama");
      });
      await act(() => {
        result.current.setContextLength!("qwen3", 65536);
      });
      await act(() => {
        result.current.setProvider("lmstudio");
      });

      expect(result.current.contextLengths).toBeUndefined();
    });

    it("stores sizes with the provider's settings when saved", async () => {
      const first = renderHook(() => useSettings());

      await waitFor(() =>
        expect(first.result.current.settingsLoaded).toBe(true),
      );
      await act(() => {
        first.result.current.setProvider("ollama");
      });
      await act(() => {
        first.result.current.setContextLength!("qwen3", 65536);
      });
      await act(async () => {
        await first.result.current.saveSettings();
      });
      first.unmount();

      const second = renderHook(() => useSettings());

      expect(second.result.current.provider).toBe("ollama");
      expect(second.result.current.contextLengths).toStrictEqual({
        qwen3: 65536,
      });
    });
  });
});
