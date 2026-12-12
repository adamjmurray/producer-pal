// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  contextLengthLookup,
  fetchLocalModels,
} from "#webui/chat/sdk/provider/local-model/local-model-catalog";
import { servePageAt } from "#webui/test-utils/page-origin-test-helpers";

const LIST_URL = "http://localhost:8888/v1/models";

// Shape copied from a real Unsloth Studio `/v1/models` response
const LOADED = {
  id: "unsloth/Qwen4-35B-A3B-GGUF",
  object: "model",
  owned_by: "unsloth-studio",
  quant: "UD-Q8_K_XL",
  context_length: 262144,
  max_context_length: 1048576,
  loaded: true,
};

const UNLOADED = {
  id: "lmstudio-community/Qwen3.8-27B-GGUF",
  object: "model",
  owned_by: "unsloth-studio",
  quant: "Q8_0",
  context_length: 4096,
  loaded: false,
};

function serveList(body: unknown, status = 200): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(() =>
    Promise.resolve(new Response(JSON.stringify(body), { status })),
  );

  vi.stubGlobal("fetch", fetchMock);

  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchLocalModels for Unsloth", () => {
  it("lists models with quant, and context only for the loaded one", async () => {
    const fetchMock = serveList({ data: [LOADED, UNLOADED] });

    expect(await fetchLocalModels("unsloth", "", "sk-unsloth-1")).toStrictEqual(
      [
        {
          id: "unsloth/Qwen4-35B-A3B-GGUF",
          loaded: true,
          contextLength: 262144,
          maxContextLength: 1048576,
          quantization: "UD-Q8_K_XL",
        },
        {
          id: "lmstudio-community/Qwen3.8-27B-GGUF",
          loaded: false,
          quantization: "Q8_0",
        },
      ],
    );

    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];

    expect(url).toBe(LIST_URL);
    expect(init.headers).toStrictEqual({
      Authorization: "Bearer sk-unsloth-1",
    });
  });

  it("skips entries without a usable string id", async () => {
    serveList({
      data: [{ loaded: true }, { id: 7 }, { id: " " }, null, LOADED],
    });

    const models = await fetchLocalModels("unsloth", "", "sk-unsloth-1");

    expect(models?.map((m) => m.id)).toStrictEqual([LOADED.id]);
  });

  it("asks nothing without a key, since Unsloth refuses every call", async () => {
    const fetchMock = serveList({ data: [LOADED] });

    expect(await fetchLocalModels("unsloth", "")).toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["a refused key", { error: "Not authenticated" }, 401],
    ["a body with no list", {}, 200],
  ])("yields nothing for %s", async (_label, body, status) => {
    serveList(body, status);

    expect(await fetchLocalModels("unsloth", "", "sk-1")).toBeUndefined();
  });

  it("yields nothing when the server can't be reached", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("down")));

    expect(await fetchLocalModels("unsloth", "", "sk-1")).toBeUndefined();
  });

  it("goes through the local model proxy from a page on this computer", async () => {
    servePageAt("http://localhost:3350");
    const fetchMock = serveList({ data: [] });

    await fetchLocalModels("unsloth", "http://127.0.0.1:8888", "sk-1");

    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    const headers = init.headers as Headers;

    expect(url).toBe("http://localhost:3350/local-model-proxy");
    expect(headers.get("x-local-model-url")).toBe(
      "http://127.0.0.1:8888/v1/models",
    );
    expect(headers.get("authorization")).toBe("Bearer sk-1");
  });
});

describe("contextLengthLookup for Unsloth", () => {
  it("reads the loaded model's context with the key", async () => {
    serveList({ data: [LOADED] });

    const lookup = contextLengthLookup(
      "unsloth",
      "",
      "unsloth/qwen4-35b-a3b-gguf",
      "sk-1",
    );

    expect(await lookup?.()).toBe(262144);
  });
});
