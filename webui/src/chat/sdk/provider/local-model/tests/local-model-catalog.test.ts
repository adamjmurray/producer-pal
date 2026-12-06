// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  contextLengthLookup,
  fetchLocalModels,
  knownThinkingLevels,
  localServerRootFor,
} from "#webui/chat/sdk/provider/local-model/local-model-catalog";

type Routes = Record<string, unknown>;

/**
 * Answer fetches by URL; anything unlisted is a 404.
 * @param routes - JSON bodies keyed by full URL
 * @returns The fetch mock
 */
function serve(routes: Routes): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn((url: string) =>
    Promise.resolve(
      url in routes
        ? new Response(JSON.stringify(routes[url]))
        : new Response("", { status: 404 }),
    ),
  );

  vi.stubGlobal("fetch", fetchMock);

  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchLocalModels for LM Studio", () => {
  const URL = "http://localhost:1234/api/v1/models";

  it("reports the model's maximum context length", async () => {
    serve({
      [URL]: {
        models: [
          { key: "a", type: "llm", max_context_length: 131072 },
          { key: "b", type: "llm", max_context_length: 0 },
        ],
      },
    });

    expect(await fetchLocalModels("lmstudio", "")).toStrictEqual([
      { id: "a", loaded: false, maxContextLength: 131072 },
      { id: "b", loaded: false },
    ]);
  });

  it("lists chat models with the loaded one's context length", async () => {
    serve({
      [URL]: {
        models: [
          {
            key: "qwen/qwen3.8-27b",
            type: "llm",
            loaded_instances: [{ config: { context_length: 24064 } }],
          },
          { key: "google/gemma-4-e4b", type: "llm", loaded_instances: [] },
          { key: "nomic-embed", type: "embedding" },
        ],
      },
    });

    expect(await fetchLocalModels("lmstudio", "")).toStrictEqual([
      { id: "qwen/qwen3.8-27b", loaded: true, contextLength: 24064 },
      { id: "google/gemma-4-e4b", loaded: false },
    ]);
  });

  it("reads a model's thinking levels from its reasoning options", async () => {
    serve({
      [URL]: {
        models: [
          {
            key: "inkling-2-mini",
            capabilities: {
              reasoning: { allowed_options: ["off", "on", "low", "high"] },
            },
          },
          { key: "plain", capabilities: {} },
        ],
      },
    });

    expect(await fetchLocalModels("lmstudio", "")).toStrictEqual([
      // "on" isn't a level; a model with capabilities but no reasoning has none.
      {
        id: "inkling-2-mini",
        loaded: false,
        thinkingLevels: ["off", "low", "high"],
      },
      { id: "plain", loaded: false, thinkingLevels: [] },
    ]);
  });

  it("reads the selected quantization and counts variants past one", async () => {
    serve({
      [URL]: {
        models: [
          {
            key: "qwen/qwen4-35b-a3b",
            quantization: { name: "Q4_K_M", bits_per_weight: 4 },
            variants: ["qwen/qwen4-35b-a3b@q4_k_m", "qwen/qwen4-35b-a3b@q8_0"],
          },
          {
            key: "solo",
            quantization: { name: "Q8_0" },
            variants: ["solo@q8_0"],
          },
        ],
      },
    });

    expect(await fetchLocalModels("lmstudio", "")).toStrictEqual([
      {
        id: "qwen/qwen4-35b-a3b",
        loaded: false,
        quantization: "Q4_K_M",
        variantCount: 2,
      },
      { id: "solo", loaded: false, quantization: "Q8_0" },
    ]);
  });

  it.each([
    ["http://studio.local:9000/v1", "http://studio.local:9000"],
    ["http://studio.local:9000/v1/", "http://studio.local:9000"],
    ["http://studio.local:9000", "http://studio.local:9000"],
    ["http://studio.local:9000//", "http://studio.local:9000"],
    ["https://host/lmstudio/v1", "https://host/lmstudio"],
    ["https://host/lmstudio/", "https://host/lmstudio"],
  ])("asks %s's server at %s", async (baseUrl, root) => {
    const fetchMock = serve({ [`${root}/api/v1/models`]: { models: [] } });

    expect(await fetchLocalModels("lmstudio", baseUrl)).toStrictEqual([]);
    expect(fetchMock).toHaveBeenCalledWith(
      `${root}/api/v1/models`,
      expect.anything(),
    );
  });

  it("leaves the context length out when a loaded instance doesn't give one", async () => {
    serve({ [URL]: { models: [{ key: "m", loaded_instances: [{}] }] } });

    expect(await fetchLocalModels("lmstudio", undefined)).toStrictEqual([
      { id: "m", loaded: true },
    ]);
  });

  it.each([
    ["an error status", {}],
    ["an unexpected body", { [URL]: { data: [] } }],
  ])("gives undefined for %s", async (_name, routes) => {
    serve(routes);

    expect(await fetchLocalModels("lmstudio", "")).toBeUndefined();
  });

  it("gives undefined when the server can't be reached", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new TypeError("down"))),
    );

    expect(await fetchLocalModels("lmstudio", "")).toBeUndefined();
  });

  it("gives undefined for a URL that doesn't parse", async () => {
    const fetchMock = serve({});

    expect(await fetchLocalModels("lmstudio", "not a url")).toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("fetchLocalModels for Ollama", () => {
  const TAGS = "http://localhost:11434/api/tags";
  const PS = "http://localhost:11434/api/ps";

  it("lists chat models, bare for :latest, with the loaded one's context length", async () => {
    serve({
      [TAGS]: {
        models: [
          { name: "qwen3.8:latest", capabilities: ["completion", "tools"] },
          { name: "gemma4:12b" },
          { name: "nemotron:latest", capabilities: ["completion", "thinking"] },
          { name: "nomic-embed-text:latest", capabilities: ["embedding"] },
        ],
      },
      [PS]: { models: [{ name: "qwen3.8:latest", context_length: 8192 }] },
    });

    expect(await fetchLocalModels("ollama", "")).toStrictEqual([
      // A model listed without capabilities has unknown levels.
      { id: "qwen3.8", loaded: true, contextLength: 8192, thinkingLevels: [] },
      { id: "gemma4:12b", loaded: false },
      {
        id: "nemotron",
        loaded: false,
        thinkingLevels: ["off", "low", "medium", "high"],
      },
    ]);
  });

  it("lists every model as unloaded when /api/ps fails", async () => {
    serve({ [TAGS]: { models: [{ name: "qwen3.8:latest" }] } });

    expect(await fetchLocalModels("ollama", "")).toStrictEqual([
      { id: "qwen3.8", loaded: false },
    ]);
  });

  it("gives undefined when /api/tags fails", async () => {
    serve({ [PS]: { models: [] } });

    expect(await fetchLocalModels("ollama", "")).toBeUndefined();
  });

  it("keeps a path prefix in front of the server's own API", async () => {
    serve({
      "https://host/ollama/api/tags": { models: [{ name: "gemma4:12b" }] },
      "https://host/api/tags": { models: [{ name: "another-service" }] },
    });

    expect(
      await fetchLocalModels("ollama", "https://host/ollama/v1"),
    ).toStrictEqual([{ id: "gemma4:12b", loaded: false }]);
  });
});

describe("contextLengthLookup", () => {
  const LM_STUDIO = {
    "http://localhost:1234/api/v1/models": {
      models: [
        {
          key: "qwen/qwen3.8-27b",
          loaded_instances: [{ config: { context_length: 24064 } }],
        },
        { key: "google/gemma-4-e4b", loaded_instances: [] },
      ],
    },
  };
  const OLLAMA = {
    "http://localhost:11434/api/tags": {
      models: [{ name: "qwen3.8:latest" }],
    },
    "http://localhost:11434/api/ps": {
      models: [{ name: "qwen3.8:latest", context_length: 8192 }],
    },
  };

  it("has no lookup for a cloud provider", () => {
    expect(contextLengthLookup("openai", undefined, "gpt-5.2")).toBeUndefined();
  });

  it.each(["qwen/qwen3.8-27b", "Qwen/Qwen3.8-27B", "qwen/qwen3.8-27b@q4_k_m"])(
    "reads LM Studio's loaded context length for %s",
    async (model) => {
      serve(LM_STUDIO);

      expect(await contextLengthLookup("lmstudio", "", model)?.()).toBe(24064);
    },
  );

  it.each(["qwen3.8", "qwen3.8:latest"])(
    "reads Ollama's loaded context length for %s",
    async (model) => {
      serve(OLLAMA);

      expect(await contextLengthLookup("ollama", "", model)?.()).toBe(8192);
    },
  );

  it("reads nothing for a model that isn't loaded", async () => {
    serve(LM_STUDIO);

    expect(
      await contextLengthLookup("lmstudio", "", "google/gemma-4-e4b")?.(),
    ).toBeUndefined();
  });

  it("reads nothing when the server can't be reached", async () => {
    serve({});

    expect(
      await contextLengthLookup("ollama", "", "qwen3.8")?.(),
    ).toBeUndefined();
  });
});

describe("knownThinkingLevels", () => {
  // A server no other test reads, so nothing is cached for it yet.
  const URL = "http://fresh:11434";

  it("gives the levels from the server's last list", async () => {
    serve({
      "http://fresh:11434/api/tags": {
        models: [{ name: "nemotron:latest", capabilities: ["thinking"] }],
      },
    });

    expect(knownThinkingLevels("ollama", URL, "nemotron")).toBeUndefined();
    await fetchLocalModels("ollama", URL);

    expect(
      knownThinkingLevels("ollama", `${URL}/v1`, "nemotron"),
    ).toStrictEqual(["off", "low", "medium", "high"]);
    expect(knownThinkingLevels("ollama", URL, "other")).toBeUndefined();
  });

  it("has none for a cloud provider", () => {
    expect(knownThinkingLevels("openai", undefined, "gpt-5.2")).toBeUndefined();
  });
});

describe("localServerRootFor", () => {
  it("drops /v1 and keeps a path prefix", () => {
    expect(localServerRootFor("ollama", "https://host/ollama/v1")).toBe(
      "https://host/ollama",
    );
  });

  it("falls back to the provider's default address", () => {
    expect(localServerRootFor("lmstudio", "")).toBe("http://localhost:1234");
  });

  it("is undefined for an invalid URL", () => {
    expect(localServerRootFor("ollama", "not a url")).toBeUndefined();
  });
});
