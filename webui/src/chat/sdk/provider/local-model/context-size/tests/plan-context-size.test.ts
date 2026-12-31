// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from "vitest";
import { servePageAt } from "#webui/test-utils/page-origin-test-helpers";
import { planContextSize } from "#webui/chat/sdk/provider/local-model/context-size/plan-context-size";

type Route = { status?: number; body?: unknown };

/** Answer each path from the table; record every call as "<path> <body>". */
function stubServer(routes: Record<string, Route>): string[] {
  const calls: string[] = [];

  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: { body?: string }) => {
      const path = new URL(url).pathname;
      const route = routes[path];

      calls.push(init?.body ? `${path} ${init.body}` : path);

      return new Response(JSON.stringify(route?.body ?? {}), {
        status: route?.status ?? (route ? 200 : 404),
      });
    }),
  );

  return calls;
}

const lmModels = (loaded: [string, number][]) => ({
  "/api/v1/models": {
    body: {
      models: [
        {
          key: "qwen3",
          type: "llm",
          max_context_length: 131072,
          loaded_instances: loaded.map(([id, context_length]) => ({
            id,
            config: { context_length },
          })),
        },
      ],
    },
  },
});

describe("planContextSize for LM Studio", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("asks before loading a model listed as not loaded, since the list can be wrong", async () => {
    const calls = stubServer({
      ...lmModels([]),
      "/api/v1/models/load": { body: { instance_id: "qwen3" } },
    });

    const plan = await planContextSize("lmstudio", undefined, "qwen3", 65536);

    expect(plan).toStrictEqual(
      expect.objectContaining({
        kind: "action",
        confirm: {
          text: "qwen3 is listed as not loaded, but that can be wrong. Check Bionic / LM Studio first, and unload the model there if it's loaded: loading it again may start a second copy and use more memory.",
          button: "Load",
        },
        start: "Loading qwen3 at 65536 tokens...",
      }),
    );
    // Planning changes nothing.
    expect(calls).toStrictEqual(["/api/v1/models"]);

    const steps: string[] = [];

    await expect(
      plan.kind === "action" ? plan.run((s) => steps.push(s)) : "",
    ).resolves.toBe("qwen3 is loaded at 65536 tokens.");
    expect(steps).toStrictEqual(["Loading qwen3 at 65536 tokens..."]);
  });

  it("asks before reloading a model loaded at another size, then does it", async () => {
    const calls = stubServer({
      ...lmModels([["qwen3", 4096]]),
      "/api/v1/models/unload": { body: { instance_id: "qwen3" } },
      "/api/v1/models/load": { body: { instance_id: "qwen3" } },
    });

    const plan = await planContextSize("lmstudio", undefined, "qwen3", 65536);

    expect(plan).toStrictEqual(
      expect.objectContaining({
        kind: "action",
        confirm: {
          text: "This reloads qwen3 at 65536 tokens. Anything else using it is affected.",
          button: "Reload",
        },
        start: "Reloading qwen3 at 65536 tokens...",
      }),
    );
    expect(calls).toHaveLength(1);

    if (plan.kind === "action") {
      await plan.run(() => {});
    }

    expect(calls.map((c) => c.split(" ")[0])).toStrictEqual([
      "/api/v1/models",
      "/api/v1/models/unload",
      "/api/v1/models/load",
    ]);
  });

  it("does nothing for a model already loaded at the size", async () => {
    stubServer(lmModels([["qwen3", 65536]]));

    await expect(
      planContextSize("lmstudio", undefined, "qwen3", 65536),
    ).resolves.toStrictEqual({
      kind: "nothing",
      message: "qwen3 is already loaded at 65536 tokens.",
    });
  });

  it("refuses a size above the maximum, naming it", async () => {
    stubServer(lmModels([["qwen3", 4096]]));

    await expect(
      planContextSize("lmstudio", undefined, "qwen3", 999999),
    ).rejects.toThrow(`999999 tokens is more than "qwen3" supports (131072).`);
  });

  it("reports a load that fails after the unload, with LM Studio's error", async () => {
    stubServer({
      ...lmModels([["qwen3", 4096]]),
      "/api/v1/models/unload": { body: { instance_id: "qwen3" } },
      "/api/v1/models/load": {
        status: 500,
        body: { error: { message: "Not enough memory" } },
      },
    });

    const plan = await planContextSize("lmstudio", undefined, "qwen3", 65536);

    await expect(
      plan.kind === "action" ? plan.run(() => {}) : "",
    ).rejects.toThrow(
      `Couldn't load "qwen3" at 65536 tokens: Not enough memory (It was unloaded first, so it isn't loaded now.)`,
    );
  });

  it("refuses an invalid URL", async () => {
    await expect(
      planContextSize("lmstudio", "not a url", "qwen3", 1),
    ).rejects.toThrow("The URL isn't valid.");
  });
});

describe("planContextSize for Ollama", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("makes the copy when run, without asking", async () => {
    const calls = stubServer({
      "/api/show": { body: { model_info: { "x.context_length": 131072 } } },
      "/api/create": { body: { status: "success" } },
    });

    const plan = await planContextSize("ollama", undefined, "qwen3:30b", 65536);

    expect(plan).toStrictEqual(
      expect.objectContaining({
        kind: "action",
        start: "Making a copy of qwen3:30b at 65536 tokens...",
      }),
    );
    expect("confirm" in plan).toBe(false);
    expect(calls).toHaveLength(0);

    await expect(
      plan.kind === "action" ? plan.run(() => {}) : "",
    ).resolves.toBe(
      "Ready: qwen3-ctx65536:30b exists. Save to use it in new conversations.",
    );
    expect(calls.map((c) => c.split(" ")[0])).toStrictEqual([
      "/api/show",
      "/api/create",
    ]);
  });

  it("refuses a size above the maximum when run, without creating", async () => {
    const calls = stubServer({
      "/api/show": { body: { model_info: { "x.context_length": 8192 } } },
    });

    const plan = await planContextSize("ollama", undefined, "qwen3", 65536);

    await expect(
      plan.kind === "action" ? plan.run(() => {}) : "",
    ).rejects.toThrow(`65536 tokens is more than "qwen3" supports (8192).`);
    expect(calls.some((c) => c.startsWith("/api/create"))).toBe(false);
  });

  it("goes through the relay on a page opened from another device", async () => {
    const calls = stubServer({
      "/local-ai/ollama/api/show": { body: {} },
      "/local-ai/ollama/api/create": { body: { status: "success" } },
    });

    servePageAt("http://192.168.1.20:3350");

    const plan = await planContextSize("ollama", undefined, "qwen3", 4096);

    if (plan.kind === "action") {
      await plan.run(() => {});
    }

    expect(calls[0]).toMatch(/^\/local-ai\/ollama\/api\/show/);
  });
});
