// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { type ClientRequest, type IncomingMessage, request } from "node:http";
import express from "express";
import { describe, expect, it } from "vitest";
import { createExpressApp } from "../../../create-express-app.ts";
import { registerLocalAiRelayRoute } from "../../../helpers/http/browser/local-ai-relay-route.ts";
import { readResponse } from "../../express-app-test-helpers.ts";
import {
  errorBodyMessage,
  itStreamsUnbuffered,
  useFakeModelServer,
  useListeningApp,
} from "./model-server-forwarding-test-helpers.ts";

interface Sent {
  status: number;
  headers: IncomingMessage["headers"];
  text: string;
}

const ANSWER_TIMEOUT_MS = 200;

describe("/local-ai relay", () => {
  const fake = useFakeModelServer();

  // node:http, not fetch: fetch won't let a test choose Host or Origin, and it
  // tidies `..` out of a path.
  const open = (
    path: string,
    options: {
      method?: string;
      headers?: Record<string, string>;
      body?: string;
    },
    onResponse: (res: IncomingMessage, req: ClientRequest) => void,
  ): ClientRequest => {
    const req = request(
      {
        host: "127.0.0.1",
        port: appPort(),
        path,
        method: options.method ?? "GET",
        agent: false,
        headers: { host: `192.168.1.20:${appPort()}`, ...options.headers },
      },
      (res) => onResponse(res, req),
    );

    req.on("error", () => undefined);
    req.end(options.body);

    return req;
  };

  const send = (
    path: string,
    options: Parameters<typeof open>[1] = {},
  ): Promise<Sent> =>
    new Promise((resolve) => {
      open(path, options, (res) =>
        readResponse(res, (status, text) =>
          resolve({ status, headers: res.headers, text }),
        ),
      );
    });

  const message = (sent: Sent): string => errorBodyMessage(sent.text);

  const ollamaName = (): string =>
    `Ollama on the computer running Live (127.0.0.1:${fake.port()})`;

  const appPort = useListeningApp(() => {
    const app = express();
    const target = `http://127.0.0.1:${fake.port()}`;

    registerLocalAiRelayRoute(app, {
      targets: { ollama: target, lmstudio: target, unsloth: target },
      answerTimeoutMs: ANSWER_TIMEOUT_MS,
    });

    return app;
  });

  describe("forwarding", () => {
    it("forwards a chat request to Ollama with its body and auth only", async () => {
      // Answer once the whole body is in, so the hit holds all of it.
      fake.answerWith((req, res) => req.on("end", () => res.end("{}")));

      const sent = await send("/local-ai/ollama/v1/chat/completions", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer not-needed",
          cookie: "secret=1",
          origin: `http://192.168.1.20:${appPort()}`,
        },
        body: '{"model":"qwen3"}',
      });

      expect(sent.status).toBe(200);
      expect(fake.hits()).toHaveLength(1);
      expect(fake.hits()[0]).toStrictEqual(
        expect.objectContaining({
          method: "POST",
          url: "/v1/chat/completions",
          body: '{"model":"qwen3"}',
        }),
      );
      expect(fake.hits()[0]?.headers.authorization).toBe("Bearer not-needed");
      expect(fake.hits()[0]?.headers.cookie).toBeUndefined();
      expect(fake.hits()[0]?.headers.origin).toBeUndefined();
    });

    it.each([
      ["ollama", "/api/tags"],
      ["ollama", "/api/ps"],
      ["ollama", "/v1/models"],
      ["lmstudio", "/api/v1/models"],
      ["lmstudio", "/v1/models"],
      ["unsloth", "/v1/models"],
    ])("forwards %s %s", async (server, path) => {
      const sent = await send(`/local-ai/${server}${path}`);

      expect(sent.status).toBe(200);
      expect(sent.text).toBe('{"data":[]}');
      expect(fake.hits()[0]?.url).toBe(path);
    });

    it("passes the server's own error status through", async () => {
      fake.answerWith((_req, res) => {
        res.writeHead(404, { "Content-Type": "application/json" });
        res.end('{"error":{"message":"model not found"}}');
      });

      const sent = await send("/local-ai/ollama/api/show", { method: "POST" });

      expect(sent.status).toBe(404);
      expect(message(sent)).toBe("model not found");
      expect(sent.headers["x-producer-pal-proxy-error"]).toBeUndefined();
    });

    itStreamsUnbuffered(fake, (onResponse) => {
      open(
        "/local-ai/ollama/v1/chat/completions",
        { method: "POST" },
        onResponse,
      );
    });
  });

  describe("failures", () => {
    it("explains when the server isn't running", async () => {
      await fake.stop();

      const sent = await send("/local-ai/ollama/v1/models");

      expect(sent.status).toBe(502);
      expect(sent.headers["x-producer-pal-proxy-error"]).toBe("true");
      expect(message(sent)).toBe(
        `Couldn't reach ${ollamaName()}. Is it running?`,
      );
    });

    it("gives up on a checked call the server never answers", async () => {
      fake.answerWith(() => undefined);

      const sent = await send("/local-ai/lmstudio/api/v1/models/unload", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: '{"instance_id":"qwen:2"}',
      });

      expect(sent.status).toBe(504);
      expect(message(sent)).toBe(
        `Bionic / LM Studio on the computer running Live (127.0.0.1:${fake.port()}) didn't start answering in time.`,
      );
    });

    it("ends a streamed reply with an error event when the server drops", async () => {
      fake.answerWith((_req, res) => {
        res.writeHead(200, { "Content-Type": "text/event-stream" });
        res.write("data: one\n\n");
        setTimeout(() => res.socket?.resetAndDestroy(), 10);
      });

      const sent = await send("/local-ai/ollama/v1/chat/completions", {
        method: "POST",
      });
      const events = sent.text.split("\n\n").filter(Boolean);

      expect(sent.status).toBe(200);
      expect(events[0]).toBe("data: one");
      expect(
        JSON.parse(events.at(-1)?.slice("data: ".length) ?? ""),
      ).toStrictEqual({
        error: {
          message: `Lost the connection to ${ollamaName()} in the middle of the reply.`,
        },
      });
    });

    it("does not follow a redirect", async () => {
      fake.answerWith((_req, res) => {
        res.writeHead(302, { Location: "http://example.com/v1/models" });
        res.end();
      });

      const sent = await send("/local-ai/ollama/v1/models");

      expect(sent.status).toBe(502);
      expect(message(sent)).toMatch(/redirect/);
      expect(fake.hits()).toHaveLength(1);
    });
  });

  describe("setting a context size", () => {
    const create = (body: unknown): Promise<Sent> =>
      send("/local-ai/ollama/api/create", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: typeof body === "string" ? body : JSON.stringify(body),
      });

    const goodCreate = {
      model: "qwen3-ctx65536:30b",
      from: "qwen3:30b",
      parameters: { num_ctx: 65536 },
      stream: false,
    };

    // Ollama with the given models installed, and the context limit /api/show
    // reports; any other call is recorded.
    const installed = (names: unknown, max?: number): void =>
      fake.answerWith((req, res) => {
        res.setHeader("Content-Type", "application/json");

        if (req.url === "/api/tags") {
          res.end(JSON.stringify(names));

          return;
        }

        if (req.url === "/api/show") {
          req.on("end", () =>
            res.end(
              JSON.stringify({
                model_info: max == null ? {} : { "qwen3.context_length": max },
              }),
            ),
          );
          req.resume();

          return;
        }

        req.on("end", () => res.end('{"status":"success"}'));
        req.resume();
      });

    const tags = (...names: string[]): unknown => ({
      models: names.map((name) => ({ name })),
    });

    const created = (): string[] =>
      fake
        .hits()
        .filter((hit) => hit.url === "/api/create")
        .map((hit) => hit.body);

    // LM Studio listing one model, "qwen" with variant "q4", limit 131072.
    const lmStudio = (): void =>
      fake.answerWith((req, res) => {
        res.setHeader("Content-Type", "application/json");

        if (req.url === "/api/v1/models") {
          res.end(
            JSON.stringify({
              models: [
                { key: "qwen", variants: ["q4"], max_context_length: 131072 },
                { key: "nolimit" },
                { key: 5 },
              ],
            }),
          );

          return;
        }

        req.on("end", () => res.end("{}"));
        req.resume();
      });

    const lmCall = (call: string, body: unknown): Promise<Sent> =>
      send(`/local-ai/lmstudio/api/v1/models/${call}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: typeof body === "string" ? body : JSON.stringify(body),
      });

    const lmCalls = (call: string): string[] =>
      fake
        .hits()
        .filter((hit) => hit.url === `/api/v1/models/${call}`)
        .map((hit) => hit.body);

    it.each(["qwen", "qwen@q4", "nolimit"])(
      "forwards LM Studio's load of %s, rebuilt from the checked fields",
      async (model) => {
        lmStudio();

        const sent = await lmCall(
          "load",
          `{ "context_length" : 65536,\n "model": "${model}" }`,
        );

        expect(sent.status).toBe(200);
        expect(lmCalls("load")).toStrictEqual([
          JSON.stringify({ model, context_length: 65536 }),
        ]);
      },
    );

    it("forwards LM Studio's unload, rebuilt", async () => {
      lmStudio();

      const sent = await lmCall("unload", ' { "instance_id" : "qwen:2" } ');

      expect(sent.status).toBe(200);
      expect(lmCalls("unload")).toStrictEqual(['{"instance_id":"qwen:2"}']);
    });

    it.each([
      ["a model it doesn't list", { model: "other", context_length: 4096 }],
      ["an unlisted variant", { model: "qwen@q8", context_length: 4096 }],
      [
        "a size above the model's limit",
        { model: "qwen", context_length: 131073 },
      ],
      [
        "a size above the fallback limit",
        { model: "nolimit", context_length: 1048577 },
      ],
      ["an extra field", { model: "qwen", context_length: 4096, gpu: "max" }],
      ["no size", { model: "qwen" }],
      ["no model", { context_length: 4096 }],
      ["a fractional size", { model: "qwen", context_length: 1.5 }],
      ["a zero size", { model: "qwen", context_length: 0 }],
      ["a text size", { model: "qwen", context_length: "4096" }],
      ["a body that isn't JSON", "load qwen"],
    ])("refuses a load with %s", async (_label, body) => {
      lmStudio();

      const sent = await lmCall("load", body);

      expect(sent.status).toBe(400);
      expect(sent.headers["x-producer-pal-proxy-error"]).toBe("true");
      expect(lmCalls("load")).toStrictEqual([]);
    });

    it("names the limit when it refuses a size", async () => {
      lmStudio();

      const sent = await lmCall("load", {
        model: "qwen",
        context_length: 999999,
      });

      expect(message(sent)).toBe(
        "999999 tokens is more than qwen supports (131072).",
      );
    });

    it.each([
      ["an extra field", { instance_id: "a", model: "qwen" }],
      ["no instance", {}],
      ["a non-text instance", { instance_id: 5 }],
      ["a body that isn't JSON", "unload"],
    ])("refuses an unload with %s", async (_label, body) => {
      lmStudio();

      const sent = await lmCall("unload", body);

      expect(sent.status).toBe(400);
      expect(lmCalls("unload")).toStrictEqual([]);
    });

    it("says so when LM Studio's models can't be read for a load", async () => {
      fake.answerWith((_req, res) => res.end("not json"));

      const sent = await lmCall("load", { model: "qwen", context_length: 1 });

      expect(sent.status).toBe(502);
    });

    it("treats a reply with no model list as nothing listed", async () => {
      fake.answerWith((_req, res) => res.end("{}"));

      const sent = await lmCall("load", { model: "qwen", context_length: 1 });

      expect(sent.status).toBe(400);
    });

    it("says so when LM Studio's model list answers with an error", async () => {
      fake.answerWith((_req, res) => {
        res.writeHead(500);
        res.end("{}");
      });

      const sent = await lmCall("load", { model: "qwen", context_length: 1 });

      expect(sent.status).toBe(502);
    });

    it("refuses a body that is too big for a load", async () => {
      lmStudio();

      const sent = await lmCall("load", {
        model: "qwen",
        context_length: 4096,
        padding: "x".repeat(5000),
      });

      expect(sent.status).toBe(413);
    });

    it.each([
      "/local-ai/lmstudio/api/v1/models/load",
      "/local-ai/lmstudio/api/v1/models/unload",
      "/local-ai/ollama/api/create",
    ])("refuses a GET of %s", async (path) => {
      const sent = await send(path);

      expect(sent.status).toBe(405);
      expect(sent.headers.allow).toBe("POST");
      expect(fake.hits()).toHaveLength(0);
    });

    it("keeps LM Studio's download out of reach", async () => {
      const sent = await send("/local-ai/lmstudio/api/v1/models/download", {
        method: "POST",
      });

      expect(sent.status).toBe(404);
      expect(fake.hits()).toHaveLength(0);
    });

    it("creates a copy of an installed model, sending only the checked fields", async () => {
      installed(tags("qwen3:30b"));

      // Spacing and key order differ from what is sent on.
      const sent = await create(
        `{ "stream" : false, "from": "qwen3:30b",\n "parameters": {"num_ctx": 65536}, "model": "qwen3-ctx65536:30b" }`,
      );

      expect(sent.status).toBe(200);
      expect(fake.hits().map((hit) => hit.url)).toStrictEqual([
        "/api/tags",
        "/api/show",
        "/api/create",
      ]);
      expect(created()).toStrictEqual([JSON.stringify(goodCreate)]);
      expect(fake.hits()[2]?.headers["content-length"]).toBe(
        String(JSON.stringify(goodCreate).length),
      );
    });

    it("accepts a bare name when its :latest is installed", async () => {
      installed(tags("lfm2.5:latest"));

      const sent = await create({
        model: "lfm2.5-ctx8192",
        from: "lfm2.5",
        parameters: { num_ctx: 8192 },
        stream: false,
      });

      expect(sent.status).toBe(200);
      expect(created()).toHaveLength(1);
    });

    it("refuses a model that isn't installed, because create would download it", async () => {
      installed(tags("other:latest"));

      const sent = await create(goodCreate);

      expect(sent.status).toBe(400);
      expect(sent.headers["x-producer-pal-proxy-error"]).toBe("true");
      expect(message(sent)).toBe(
        "qwen3:30b isn't installed, and the relay doesn't download models.",
      );
      expect(created()).toHaveLength(0);
    });

    it("treats a tag list with no models as nothing installed", async () => {
      installed({});

      const sent = await create(goodCreate);

      expect(sent.status).toBe(400);
      expect(created()).toHaveLength(0);
    });

    it("ignores tag entries without a name", async () => {
      installed({ models: [{}, { name: 5 }, { name: "qwen3:30b" }] });

      const sent = await create(goodCreate);

      expect(sent.status).toBe(200);
    });

    it("says so when it can't read the installed models", async () => {
      fake.answerWith((_req, res) => res.end("not json"));

      const sent = await create(goodCreate);

      expect(sent.status).toBe(502);
      expect(message(sent)).toBe(
        `Couldn't check ${ollamaName()}'s models. Is it running?`,
      );
    });

    it.each([
      ["a different copy name", { ...goodCreate, model: "qwen3:30b" }],
      ["a name for another size", { ...goodCreate, model: "qwen3-ctx1:30b" }],
      ["an extra field", { ...goodCreate, template: "{{ .Prompt }}" }],
      [
        "a system prompt in the parameters",
        {
          ...goodCreate,
          parameters: { num_ctx: 65536, stop: ["x"] },
        },
      ],
      ["no num_ctx", { ...goodCreate, parameters: {} }],
      ["a text num_ctx", { ...goodCreate, parameters: { num_ctx: "65536" } }],
      ["a fractional num_ctx", { ...goodCreate, parameters: { num_ctx: 1.5 } }],
      ["a zero num_ctx", { ...goodCreate, parameters: { num_ctx: 0 } }],
      ["no parameters", { ...goodCreate, parameters: undefined }],
      ["a null parameters", { ...goodCreate, parameters: null }],
      ["streaming", { ...goodCreate, stream: true }],
      ["no stream flag", { ...goodCreate, stream: undefined }],
      ["no from", { ...goodCreate, from: undefined }],
      ["an empty from", { ...goodCreate, from: "" }],
      ["an overlong from", { ...goodCreate, from: "x".repeat(201) }],
      ["a body that isn't an object", "[1]"],
      ["a body that isn't JSON", "pull qwen3"],
    ])("refuses a create with %s", async (_label, body) => {
      installed(tags("qwen3:30b", "qwen3"));

      const sent = await create(body);

      expect(sent.status).toBe(400);
      expect(sent.headers["x-producer-pal-proxy-error"]).toBe("true");
      expect(message(sent)).toMatch(/^The local AI relay only creates/);
      expect(fake.hits()).toHaveLength(0);
    });

    it("refuses a size above the model's own limit, naming it", async () => {
      installed(tags("qwen3:30b"), 8192);

      const sent = await create(goodCreate);

      expect(sent.status).toBe(400);
      expect(message(sent)).toBe(
        "65536 tokens is more than qwen3:30b supports (8192).",
      );
      expect(created()).toHaveLength(0);
    });

    it("allows a size equal to the model's limit", async () => {
      installed(tags("qwen3:30b"), 65536);

      const sent = await create(goodCreate);

      expect(sent.status).toBe(200);
    });

    it("treats a show reply with no model info as an unknown limit", async () => {
      fake.answerWith((req, res) => {
        res.setHeader("Content-Type", "application/json");
        req.on("end", () =>
          res.end(
            req.url === "/api/tags" ? JSON.stringify(tags("qwen3:30b")) : "{}",
          ),
        );
        req.resume();
      });

      const sent = await create(goodCreate);

      expect(sent.status).toBe(200);
    });

    it("limits a size to 1,048,576 when the model's limit is unknown", async () => {
      installed(tags("qwen3:30b"));

      const big = 1048577;
      const sent = await create({
        ...goodCreate,
        model: `qwen3-ctx${big}:30b`,
        parameters: { num_ctx: big },
      });

      expect(sent.status).toBe(400);
      expect(message(sent)).toBe(
        `${big} tokens is more than qwen3:30b supports (1048576).`,
      );

      const allowed = await create(goodCreate);

      expect(allowed.status).toBe(200);
    });

    it("answers success without creating when the copy already exists", async () => {
      installed(tags("qwen3:30b", "qwen3-ctx65536:30b"), 1);

      const sent = await create(goodCreate);

      expect(sent.status).toBe(200);
      expect(JSON.parse(sent.text)).toStrictEqual({ status: "success" });
      expect(created()).toHaveLength(0);
      expect(fake.hits().map((hit) => hit.url)).toStrictEqual(["/api/tags"]);
    });

    it("refuses a create body that is too big", async () => {
      installed(tags("qwen3:30b"));

      const sent = await create(
        JSON.stringify({ ...goodCreate, padding: "x".repeat(5000) }),
      );

      expect(sent.status).toBe(413);
      expect(fake.hits()).toHaveLength(0);
    });
  });

  describe("refusals", () => {
    it.each([
      ["an unknown server", "/local-ai/other/v1/models"],
      ["an Ollama path the chat doesn't use", "/local-ai/ollama/api/delete"],
      ["Ollama's model download", "/local-ai/ollama/api/pull"],
      [
        "Ollama's version, which the chat doesn't need",
        "/local-ai/ollama/api/version",
      ],
      ["a path that climbs out", "/local-ai/ollama/v1/../api/delete"],
      ["an Ollama-only path on Bionic", "/local-ai/lmstudio/api/tags"],
      ["the bare prefix", "/local-ai"],
      ["an inherited property name", "/local-ai/constructor/v1/models"],
    ])("refuses %s", async (_label, path) => {
      const sent = await send(path, { method: "POST" });

      expect(sent.status).toBe(404);
      expect(sent.headers["x-producer-pal-proxy-error"]).toBe("true");
      expect(fake.hits()).toHaveLength(0);
    });

    it("answers only GET and POST", async () => {
      const sent = await send("/local-ai/ollama/v1/models", { method: "PUT" });

      expect(sent.status).toBe(405);
      expect(sent.headers.allow).toBe("GET, POST");
      expect(fake.hits()).toHaveLength(0);
    });

    it("refuses another website's page", async () => {
      const sent = await send("/local-ai/ollama/v1/models", {
        headers: { origin: "https://evil.example" },
      });

      expect(sent.status).toBe(403);
      expect(fake.hits()).toHaveLength(0);
    });

    it("serves the chat page over a tunnel's own origin", async () => {
      const sent = await send("/local-ai/ollama/v1/models", {
        headers: {
          host: "abc.trycloudflare.com",
          origin: "https://abc.trycloudflare.com",
        },
      });

      expect(sent.status).toBe(200);
    });
  });
});

describe("/local-ai relay in the app", () => {
  const appPort = useListeningApp(createExpressApp);

  // A refused path proves the route is mounted without calling a real Ollama.
  it("is mounted ahead of the rest of the app", async () => {
    const res = await fetch(
      `http://127.0.0.1:${appPort()}/local-ai/ollama/api/pull`,
      { method: "POST", body: "{}" },
    );

    expect(res.status).toBe(404);
    expect(res.headers.get("x-producer-pal-proxy-error")).toBe("true");
  });
});
