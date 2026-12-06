// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from "vitest";
import { contextModelName } from "#src/shared/config";
import { localServerCall } from "#webui/chat/sdk/provider/local-model/context-size/local-server-request";
import {
  createOllamaContextModel,
  readOllamaMaxContext,
} from "#webui/chat/sdk/provider/local-model/context-size/ollama-context";
import {
  callLog,
  type Routes,
  stubServer,
} from "#webui/chat/sdk/provider/local-model/context-size/tests/local-server-test-helpers";

const ROOT = "http://localhost:11434";
const call = localServerCall("Ollama", ROOT);

/** Create the copy of a model at a size, named as the callers name it. */
const copyOf = (model: string, tokens: number, via = call): Promise<string> =>
  createOllamaContextModel(via, model, tokens, contextModelName(model, tokens));

const OLLAMA: Routes = {
  "/api/show": { body: { model_info: { "lfm2moe.context_length": 128000 } } },
  "/api/create": { body: { status: "success" } },
};

describe("createOllamaContextModel", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("creates the copy and returns its name", async () => {
    const fetchMock = stubServer(OLLAMA);

    await expect(copyOf("lfm2.5", 65536)).resolves.toBe("lfm2.5-ctx65536");

    const create = fetchMock.mock.calls.find(
      ([url]) => url === `${ROOT}/api/create`,
    );

    expect(JSON.parse(create?.[1].body as string)).toStrictEqual({
      model: "lfm2.5-ctx65536",
      from: "lfm2.5",
      parameters: { num_ctx: 65536 },
      stream: false,
    });
  });

  // Behind a proxy the server's API sits under the same prefix as `/v1`.
  it("keeps the path prefix of the root", async () => {
    const fetchMock = stubServer({
      "/ollama/api/show": OLLAMA["/api/show"] as never,
      "/ollama/api/create": OLLAMA["/api/create"] as never,
    });

    await copyOf(
      "lfm2.5",
      65536,
      localServerCall("Ollama", "https://host/ollama"),
    );

    expect(fetchMock.mock.calls.map(([url]) => url)).toStrictEqual([
      "https://host/ollama/api/show",
      "https://host/ollama/api/create",
    ]);
  });

  it("allows a size equal to the model's maximum", async () => {
    stubServer(OLLAMA);

    await expect(copyOf("lfm2.5", 128000)).resolves.toBe("lfm2.5-ctx128000");
  });

  it("creates the copy when the model reports no maximum", async () => {
    stubServer({ ...OLLAMA, "/api/show": { body: { model_info: {} } } });

    await expect(copyOf("lfm2.5", 999999)).resolves.toBe("lfm2.5-ctx999999");
  });

  it("creates the copy when the show reply has no model_info", async () => {
    stubServer({ ...OLLAMA, "/api/show": { body: {} } });

    await expect(copyOf("lfm2.5", 4096)).resolves.toBe("lfm2.5-ctx4096");
  });

  it("refuses a size above the model's maximum, without creating", async () => {
    const fetchMock = stubServer(OLLAMA);

    await expect(copyOf("lfm2.5", 200000)).rejects.toThrow(
      `200000 tokens is more than "lfm2.5" supports (128000).`,
    );
    expect(callLog(fetchMock)).toStrictEqual(['/api/show {"model":"lfm2.5"}']);
  });

  it("never creates from a model that isn't installed (create would download it)", async () => {
    const fetchMock = stubServer({
      ...OLLAMA,
      "/api/show": { status: 404, body: { error: "model 'nope' not found" } },
    });

    await expect(copyOf("nope", 65536)).rejects.toThrow(
      `Model "nope" not found on Ollama: model 'nope' not found`,
    );
    expect(callLog(fetchMock).some((c) => c.startsWith("/api/create"))).toBe(
      false,
    );
  });

  it("reports a missing model whose error isn't JSON", async () => {
    stubServer({ ...OLLAMA, "/api/show": { status: 500, body: "boom\n" } });

    await expect(copyOf("nope", 65536)).rejects.toThrow(
      `not found on Ollama: boom`,
    );
  });

  it("reports an empty error body", async () => {
    stubServer({ ...OLLAMA, "/api/show": { status: 500, body: "" } });

    await expect(copyOf("nope", 65536)).rejects.toThrow(
      `not found on Ollama: no details`,
    );
  });

  it("reports a failed create with the server's error", async () => {
    stubServer({
      ...OLLAMA,
      "/api/create": { status: 400, body: { error: "bad parameter" } },
    });

    await expect(copyOf("lfm2.5", 65536)).rejects.toThrow(
      `Couldn't create "lfm2.5-ctx65536" from "lfm2.5": bad parameter`,
    );
  });

  it("reports a create that answers without success", async () => {
    stubServer({ ...OLLAMA, "/api/create": { body: [1, 2] } });

    await expect(copyOf("lfm2.5", 65536)).rejects.toThrow(
      `Couldn't create "lfm2.5-ctx65536" from "lfm2.5": [1,2]`,
    );
  });

  it("reports a timeout of the create call with its longer limit", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string) => {
        if (new URL(input).pathname === "/api/create") {
          throw new DOMException("timed out", "TimeoutError");
        }

        return new Response(JSON.stringify({ model_info: {} }));
      }),
    );

    await expect(copyOf("lfm2.5", 65536)).rejects.toThrow(
      "didn't answer /api/create within 60s.",
    );
  });
});

describe("readOllamaMaxContext", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reads the architecture's context length", async () => {
    stubServer(OLLAMA);

    await expect(readOllamaMaxContext(call, "lfm2.5")).resolves.toBe(128000);
  });

  it("is undefined when the server doesn't say", async () => {
    stubServer({ "/api/show": { body: {} } });

    await expect(readOllamaMaxContext(call, "lfm2.5")).resolves.toBeUndefined();
  });
});
