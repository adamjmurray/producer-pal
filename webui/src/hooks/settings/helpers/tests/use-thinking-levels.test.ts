// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * @vitest-environment happy-dom
 */
import { renderHook } from "@testing-library/preact";
import { describe, expect, it, vi } from "vitest";
import { type LocalModel } from "#webui/chat/sdk/provider/local-model/local-model-catalog";
import { useLocalModels } from "#webui/hooks/settings/helpers/use-local-models";
import { useThinkingLevels } from "#webui/hooks/settings/helpers/use-thinking-levels";

vi.mock(import("#webui/hooks/settings/helpers/use-local-models"), () => ({
  useLocalModels: vi.fn((): LocalModel[] => [
    { id: "nemotron", loaded: true, thinkingLevels: ["off", "high"] },
  ]),
}));

describe("useThinkingLevels", () => {
  it("takes a local model's levels from its server", () => {
    const { result } = renderHook(() =>
      useThinkingLevels("ollama", "nemotron", "http://x"),
    );

    expect(result.current).toStrictEqual(["off", "high"]);
    expect(useLocalModels).toHaveBeenCalledWith("ollama", "http://x");
  });

  it("falls back to the provider's levels for a model the server didn't list", () => {
    const { result } = renderHook(() =>
      useThinkingLevels("lmstudio", "other", undefined),
    );

    expect(result.current).toContain("xhigh");
  });

  it("ignores the local list for a cloud provider", () => {
    const { result } = renderHook(() =>
      useThinkingLevels("mistral", "nemotron", undefined),
    );

    expect(result.current).toStrictEqual(["off", "high"]);
    expect(
      renderHook(() => useThinkingLevels("mistral", "codestral-latest", null))
        .result.current,
    ).toStrictEqual([]);
  });
});
