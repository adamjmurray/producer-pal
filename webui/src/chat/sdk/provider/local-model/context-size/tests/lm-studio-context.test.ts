// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ensureLmStudioContext,
  type LmStudioModel,
  lmStudioModelKey,
  loadLmStudioContext,
  planLmStudioContext,
  readLmStudioModels,
} from "#webui/chat/sdk/provider/local-model/context-size/lm-studio-context";
import { localServerCall } from "#webui/chat/sdk/provider/local-model/context-size/local-server-request";
import {
  callLog,
  stubServer,
} from "#webui/chat/sdk/provider/local-model/context-size/tests/local-server-test-helpers";

const call = localServerCall("LM Studio", "http://localhost:1234");

function entry(
  key: string,
  loaded: [string, number][] = [],
  max = 131072,
): Record<string, unknown> {
  return {
    key,
    type: "llm",
    max_context_length: max,
    loaded_instances: loaded.map(([id, context_length]) => ({
      id,
      config: { context_length, parallel: 4 },
    })),
  };
}

const MODELS = (loaded: [string, number][] = []) => ({
  "/api/v1/models": {
    body: { models: [entry("qwen/qwen3.8-27b", loaded), entry("other")] },
  },
});

describe("lmStudioModelKey", () => {
  it("ignores case, whitespace and an @variant suffix", () => {
    expect(lmStudioModelKey(" Qwen/Qwen3.8-27B@q4_k_m ")).toBe(
      "qwen/qwen3.8-27b",
    );
  });
});

describe("readLmStudioModels", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("lists chat models with their instances, skipping embedding models", async () => {
    stubServer({
      "/api/v1/models": {
        body: {
          models: [
            entry("a", [["a", 32768]]),
            { key: "emb", type: "embedding" },
            { key: "bare" },
          ],
        },
      },
    });

    await expect(readLmStudioModels(call)).resolves.toStrictEqual([
      {
        key: "a",
        maxContextLength: 131072,
        instances: [{ id: "a", contextLength: 32768 }],
      },
      { key: "bare", instances: [] },
    ]);
  });

  it("leaves out sizes that aren't numbers", async () => {
    stubServer({
      "/api/v1/models": {
        body: {
          models: [
            {
              key: "a",
              max_context_length: "big",
              loaded_instances: [{ id: "a" }],
            },
          ],
        },
      },
    });

    await expect(readLmStudioModels(call)).resolves.toStrictEqual([
      { key: "a", instances: [{ id: "a" }] },
    ]);
  });

  it("reports a list it can't read, with the server's error", async () => {
    stubServer({
      "/api/v1/models": { status: 500, body: { error: { message: "busy" } } },
    });

    await expect(readLmStudioModels(call)).rejects.toThrow(
      `Couldn't read the model list from LM Studio: busy`,
    );
  });
});

describe("planLmStudioContext", () => {
  const model = (
    instances: LmStudioModel["instances"],
    maxContextLength?: number,
  ): LmStudioModel => ({
    key: "qwen/qwen3.8-27b",
    ...(maxContextLength != null && { maxContextLength }),
    instances,
  });

  it("loads a model that isn't loaded, with nothing to unload", () => {
    expect(
      planLmStudioContext([model([])], "qwen/qwen3.8-27b", 65536),
    ).toStrictEqual({ kind: "load", key: "qwen/qwen3.8-27b", unload: [] });
  });

  it("uses the instance already at exactly that size", () => {
    const loaded = model([
      { id: "qwen/qwen3.8-27b", contextLength: 4096 },
      { id: "qwen/qwen3.8-27b:2", contextLength: 65536 },
    ]);

    expect(
      planLmStudioContext([loaded], "qwen/qwen3.8-27b", 65536),
    ).toStrictEqual({ kind: "use", instanceId: "qwen/qwen3.8-27b:2" });
  });

  it("unloads every instance when none is at the size", () => {
    const loaded = model([
      { id: "qwen/qwen3.8-27b", contextLength: 4096 },
      { id: "qwen/qwen3.8-27b:2" },
    ]);

    expect(
      planLmStudioContext([loaded], "qwen/qwen3.8-27b", 65536),
    ).toStrictEqual({
      kind: "load",
      key: "qwen/qwen3.8-27b",
      unload: ["qwen/qwen3.8-27b", "qwen/qwen3.8-27b:2"],
    });
  });

  it("finds the model ignoring an @variant suffix", () => {
    expect(
      planLmStudioContext([model([])], "Qwen/qwen3.8-27b@q4_k_m", 8192),
    ).toStrictEqual(
      expect.objectContaining({ kind: "load", key: "qwen/qwen3.8-27b" }),
    );
  });

  it("refuses a size above the maximum, naming it", () => {
    expect(() =>
      planLmStudioContext([model([], 131072)], "qwen/qwen3.8-27b", 131073),
    ).toThrow(
      `131073 tokens is more than "qwen/qwen3.8-27b" supports (131072).`,
    );
  });

  it("allows exactly the maximum, and any size when no maximum is known", () => {
    expect(
      planLmStudioContext([model([], 131072)], "qwen/qwen3.8-27b", 131072).kind,
    ).toBe("load");
    expect(
      planLmStudioContext([model([])], "qwen/qwen3.8-27b", 999999999).kind,
    ).toBe("load");
  });

  it("refuses a model that isn't listed", () => {
    expect(() => planLmStudioContext([model([])], "nope", 4096)).toThrow(
      `Model "nope" isn't in LM Studio's model list.`,
    );
  });
});

describe("loadLmStudioContext", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const LOADED = {
    body: { type: "llm", instance_id: "qwen/qwen3.8-27b:2", status: "loaded" },
  };

  it("unloads each instance, then loads at the size", async () => {
    const fetchMock = stubServer({
      "/api/v1/models/unload": { body: { instance_id: "x" } },
      "/api/v1/models/load": LOADED,
    });
    const steps: string[] = [];

    await expect(
      loadLmStudioContext(
        call,
        { kind: "load", key: "qwen/qwen3.8-27b", unload: ["a", "a:2"] },
        65536,
        (step) => steps.push(step),
      ),
    ).resolves.toBe("qwen/qwen3.8-27b:2");
    expect(callLog(fetchMock)).toStrictEqual([
      '/api/v1/models/unload {"instance_id":"a"}',
      '/api/v1/models/unload {"instance_id":"a:2"}',
      '/api/v1/models/load {"model":"qwen/qwen3.8-27b","context_length":65536}',
    ]);
    expect(steps).toStrictEqual([
      "Unloading a...",
      "Unloading a:2...",
      "Reloading qwen/qwen3.8-27b at 65536 tokens...",
    ]);
  });

  it("loads without unloading when nothing is loaded", async () => {
    const fetchMock = stubServer({ "/api/v1/models/load": LOADED });
    const steps: string[] = [];

    await loadLmStudioContext(
      call,
      { kind: "load", key: "k", unload: [] },
      4096,
      (step) => steps.push(step),
    );

    expect(callLog(fetchMock)).toHaveLength(1);
    expect(steps).toStrictEqual(["Loading k at 4096 tokens..."]);
  });

  it("goes on when an instance is already gone", async () => {
    stubServer({
      "/api/v1/models/unload": {
        status: 404,
        body: { error: { type: "model_not_found", message: "no such" } },
      },
      "/api/v1/models/load": LOADED,
    });

    await expect(
      loadLmStudioContext(call, { kind: "load", key: "k", unload: ["a"] }, 1),
    ).resolves.toBe("qwen/qwen3.8-27b:2");
  });

  it("stops on an unload that fails, without loading", async () => {
    const fetchMock = stubServer({
      "/api/v1/models/unload": {
        status: 500,
        body: { error: { type: "internal", message: "stuck" } },
      },
      "/api/v1/models/load": LOADED,
    });

    await expect(
      loadLmStudioContext(call, { kind: "load", key: "k", unload: ["a"] }, 1),
    ).rejects.toThrow(`Couldn't unload "a": stuck`);
    expect(callLog(fetchMock)).toHaveLength(1);
  });

  it("says which instances were already unloaded when a later unload fails", async () => {
    let unloads = 0;

    stubServer({
      "/api/v1/models/unload": () =>
        ++unloads === 1
          ? { body: { instance_id: "a" } }
          : { status: 500, body: { error: { message: "stuck" } } },
      "/api/v1/models/load": LOADED,
    });

    await expect(
      loadLmStudioContext(
        call,
        { kind: "load", key: "k", unload: ["a", "b", "c"] },
        1,
      ),
    ).rejects.toThrow(`Couldn't unload "b": stuck Already unloaded: a.`);
  });

  it("says the model is no longer loaded when the load fails after an unload", async () => {
    stubServer({
      "/api/v1/models/unload": { body: { instance_id: "a" } },
      "/api/v1/models/load": {
        status: 500,
        body: { error: { type: "oom", message: "Not enough memory" } },
      },
    });

    await expect(
      loadLmStudioContext(
        call,
        { kind: "load", key: "k", unload: ["a"] },
        65536,
      ),
    ).rejects.toThrow(
      `Couldn't load "k" at 65536 tokens: Not enough memory (It was unloaded first, so it isn't loaded now.)`,
    );
  });

  it("doesn't mention an unload when there was none", async () => {
    stubServer({
      "/api/v1/models/load": {
        status: 500,
        body: { error: { message: "no" } },
      },
    });

    await expect(
      loadLmStudioContext(call, { kind: "load", key: "k", unload: [] }, 1),
    ).rejects.toThrow(/^Couldn't load "k" at 1 tokens: no$/);
  });

  it("treats a load reply without an instance id as a failure", async () => {
    stubServer({ "/api/v1/models/load": { body: { status: "loaded" } } });

    await expect(
      loadLmStudioContext(call, { kind: "load", key: "k", unload: [] }, 1),
    ).rejects.toThrow(`Couldn't load "k" at 1 tokens:`);
  });
});

describe("ensureLmStudioContext", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("uses an instance already at the size without touching the server", async () => {
    const fetchMock = stubServer(MODELS([["qwen/qwen3.8-27b", 65536]]));

    await expect(
      ensureLmStudioContext(call, "qwen/qwen3.8-27b", 65536),
    ).resolves.toStrictEqual({
      instanceId: "qwen/qwen3.8-27b",
      loaded: false,
      reloaded: false,
    });
    expect(callLog(fetchMock)).toStrictEqual(["/api/v1/models"]);
  });

  it("reloads a model loaded at another size", async () => {
    const fetchMock = stubServer({
      ...MODELS([["qwen/qwen3.8-27b", 4096]]),
      "/api/v1/models/unload": { body: { instance_id: "qwen/qwen3.8-27b" } },
      "/api/v1/models/load": { body: { instance_id: "qwen/qwen3.8-27b" } },
    });

    await expect(
      ensureLmStudioContext(call, "qwen/qwen3.8-27b", 65536),
    ).resolves.toStrictEqual({
      instanceId: "qwen/qwen3.8-27b",
      loaded: true,
      reloaded: true,
    });
    expect(callLog(fetchMock).map((c) => c.split(" ")[0])).toStrictEqual([
      "/api/v1/models",
      "/api/v1/models/unload",
      "/api/v1/models/load",
    ]);
  });

  it("loads a model that wasn't loaded without calling it a reload", async () => {
    stubServer({
      ...MODELS([]),
      "/api/v1/models/load": { body: { instance_id: "qwen/qwen3.8-27b" } },
    });

    await expect(
      ensureLmStudioContext(call, "qwen/qwen3.8-27b", 65536),
    ).resolves.toStrictEqual({
      instanceId: "qwen/qwen3.8-27b",
      loaded: true,
      reloaded: false,
    });
  });

  it("refuses a size above the maximum before changing anything", async () => {
    const fetchMock = stubServer(MODELS([["qwen/qwen3.8-27b", 4096]]));

    await expect(
      ensureLmStudioContext(call, "qwen/qwen3.8-27b", 999999999),
    ).rejects.toThrow("supports (131072)");
    expect(callLog(fetchMock)).toStrictEqual(["/api/v1/models"]);
  });
});
