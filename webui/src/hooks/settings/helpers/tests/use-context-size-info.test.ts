// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from "@testing-library/preact";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readOllamaMaxContext } from "#webui/chat/sdk/provider/local-model/context-size/ollama-context";
import { type LocalModel } from "#webui/chat/sdk/provider/local-model/local-model-catalog";
import { useContextSizeInfo } from "#webui/hooks/settings/helpers/use-context-size-info";
import { useLocalModels } from "#webui/hooks/settings/helpers/use-local-models";

vi.mock(import("#webui/hooks/settings/helpers/use-local-models"), () => ({
  useLocalModels: vi.fn(),
  notifyLocalModelsChanged: vi.fn(),
}));
vi.mock(
  import("#webui/chat/sdk/provider/local-model/context-size/local-server-request"),
  () => ({
    // Stands in for the call function, so a test can see what it was made for.
    localServerCall: vi.fn(
      (name: string, root: string) => `${name} ${root}` as never,
    ),
  }),
);
vi.mock(
  import("#webui/chat/sdk/provider/local-model/context-size/ollama-context"),
  () => ({
    readOllamaMaxContext: vi.fn(),
    createOllamaContextModel: vi.fn(),
  }),
);

function listed(models: LocalModel[] | undefined): void {
  vi.mocked(useLocalModels).mockReturnValue(models);
}

describe("useContextSizeInfo", () => {
  beforeEach(() => {
    vi.mocked(readOllamaMaxContext).mockReset();
    vi.mocked(readOllamaMaxContext).mockResolvedValue(131072);
  });

  it("reads LM Studio's maximum and loaded size from its list", () => {
    listed([
      {
        id: "qwen3",
        loaded: true,
        contextLength: 4096,
        maxContextLength: 8192,
      },
    ]);

    const { result } = renderHook(() =>
      useContextSizeInfo("lmstudio", "http://x", "qwen3", undefined),
    );

    expect(result.current).toStrictEqual({ max: 8192, loadedAt: 4096 });
    expect(readOllamaMaxContext).not.toHaveBeenCalled();
  });

  it("knows nothing before the list is read", () => {
    listed(undefined);

    const { result } = renderHook(() =>
      useContextSizeInfo("lmstudio", "http://x", "qwen3", undefined),
    );

    expect(result.current).toStrictEqual({});
  });

  it("asks Ollama about the one model for its maximum", async () => {
    listed([{ id: "qwen3", loaded: true, contextLength: 4096 }]);

    const { result } = renderHook(() =>
      useContextSizeInfo("ollama", "http://x", "qwen3", undefined),
    );

    await act(async () => {});

    expect(readOllamaMaxContext).toHaveBeenCalledWith(
      "Ollama http://x",
      "qwen3",
    );
    expect(result.current).toStrictEqual({ max: 131072, loadedAt: 4096 });
  });

  it("reads the copy's loaded size once a size is applied", async () => {
    listed([
      { id: "qwen3", loaded: true, contextLength: 4096 },
      { id: "qwen3-ctx65536", loaded: true, contextLength: 65536 },
    ]);

    const { result } = renderHook(() =>
      useContextSizeInfo("ollama", "http://x", "qwen3", 65536),
    );

    await act(async () => {});

    expect(result.current.loadedAt).toBe(65536);
  });

  it("shows no maximum when Ollama can't say", async () => {
    listed([]);
    vi.mocked(readOllamaMaxContext).mockRejectedValue(new Error("gone"));

    const { result } = renderHook(() =>
      useContextSizeInfo("ollama", "http://x", "qwen3", undefined),
    );

    await act(async () => {});

    expect(result.current).toStrictEqual({});
  });

  it("drops the maximum of the previous model", async () => {
    listed([]);

    const { result, rerender } = renderHook(
      ({ model }) => useContextSizeInfo("ollama", "http://x", model, undefined),
      { initialProps: { model: "a" } },
    );

    await act(async () => {});
    expect(result.current.max).toBe(131072);

    vi.mocked(readOllamaMaxContext).mockReturnValue(new Promise(() => {}));
    rerender({ model: "b" });

    expect(result.current.max).toBeUndefined();
  });

  it("ignores a late maximum for a model no longer selected", async () => {
    listed([]);

    let answer: (max: number) => void = () => {};

    vi.mocked(readOllamaMaxContext).mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );

    const { result, rerender } = renderHook(
      ({ model }) => useContextSizeInfo("ollama", "http://x", model, undefined),
      { initialProps: { model: "a" } },
    );

    rerender({ model: "" });
    await act(async () => answer(999));

    expect(result.current.max).toBeUndefined();
  });

  it("doesn't ask without a model or for an invalid URL", () => {
    listed([]);
    renderHook(() => useContextSizeInfo("ollama", "http://x", "", undefined));
    renderHook(() =>
      useContextSizeInfo("ollama", "not a url", "qwen3", undefined),
    );

    expect(readOllamaMaxContext).not.toHaveBeenCalled();
  });
});
