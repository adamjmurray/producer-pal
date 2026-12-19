// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { type ClientRequest, request } from "node:http";
import express, { type Response } from "express";
import {
  type MockInstance,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  browserGoneSignal,
  forwardToModelServer,
} from "../../../helpers/http/browser/model-server-forwarding.ts";
import {
  useFakeModelServer,
  useRelayApp,
} from "./model-server-forwarding-test-helpers.ts";

const FIVE_MINUTES_MS = 5 * 60 * 1000;
const SETTLE_MS = 50;

// The 5-minute timers armed since the test began. Other timers are ignored.
function useAnswerTimerSpy(): () => unknown[] {
  let timers: MockInstance<typeof setTimeout>;

  beforeEach(() => {
    timers = vi.spyOn(globalThis, "setTimeout");
  });

  afterEach(() => {
    timers.mockRestore();
  });

  return () => timers.mock.calls.filter((call) => call[1] === FIVE_MINUTES_MS);
}

const settle = (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, SETTLE_MS));

// A browser that leaves while the relay is still checking its call must not
// get the call forwarded, and must leave nothing running.
describe("a browser that leaves before the relay forwards", () => {
  const fake = useFakeModelServer();

  const appPort = useRelayApp(fake);

  const answerTimers = useAnswerTimerSpy();
  let answered: MockInstance<typeof express.response.json>;

  beforeEach(() => {
    answered = vi.spyOn(express.response, "json");
  });

  afterEach(() => {
    answered.mockRestore();
  });

  // Holds every lookup open. Resolves when the first one arrives, and
  // `dropped` resolves when the relay gives up on it.
  const holdLookups = (): {
    arrived: Promise<void>;
    dropped: Promise<void>;
  } => {
    let arrive = (): void => undefined;
    let drop = (): void => undefined;
    const arrived = new Promise<void>((resolve) => (arrive = resolve));
    const dropped = new Promise<void>((resolve) => (drop = resolve));

    fake.answerWith((_req, res) => {
      arrive();
      res.on("close", drop);
    });

    return { arrived, dropped };
  };

  const post = (path: string, body: string, end = true): ClientRequest => {
    const req = request({
      host: "127.0.0.1",
      port: appPort(),
      path: `/local-ai/${path}`,
      method: "POST",
      agent: false,
      headers: {
        host: `localhost:${appPort()}`,
        "content-type": "application/json",
        "content-length": end ? Buffer.byteLength(body) : 1000,
      },
    });

    req.on("error", () => undefined);

    if (end) {
      req.end(body);
    } else {
      req.write(body);
    }

    return req;
  };

  const expectNothingForwarded = (lookups: string[]): void => {
    expect(fake.hits().map((hit) => hit.url)).toStrictEqual(lookups);
    expect(answerTimers()).toHaveLength(0);
    // Nobody is left to answer.
    expect(answered).not.toHaveBeenCalled();
  };

  it("sends no Ollama create, and aborts the lookup", async () => {
    const held = holdLookups();
    const req = post(
      "ollama/api/create",
      JSON.stringify({
        model: "qwen3-ctx65536:30b",
        from: "qwen3:30b",
        parameters: { num_ctx: 65536 },
        stream: false,
      }),
    );

    await held.arrived;
    req.destroy();
    await held.dropped;
    await settle();

    expectNothingForwarded(["/api/tags"]);
  });

  it("sends no LM Studio load, and aborts the lookup", async () => {
    const held = holdLookups();
    const req = post(
      "lmstudio/api/v1/models/load",
      JSON.stringify({ model: "qwen", context_length: 65536 }),
    );

    await held.arrived;
    req.destroy();
    await held.dropped;
    await settle();

    expectNothingForwarded(["/api/v1/models"]);
  });

  it("answers nothing when it leaves while the body is still arriving", async () => {
    const req = post("lmstudio/api/v1/models/load", '{"model":', false);

    await settle();
    req.destroy();
    await settle();

    expectNothingForwarded([]);
  });
});

describe("forwardToModelServer", () => {
  const fake = useFakeModelServer();
  const answerTimers = useAnswerTimerSpy();

  it.each([
    ["destroyed", { destroyed: true, writableEnded: false }],
    ["ended", { destroyed: false, writableEnded: true }],
  ])(
    "sends nothing for a response that is already %s",
    async (_label, gone) => {
      forwardToModelServer(
        { method: "GET", headers: {} } as never,
        gone as unknown as Response,
        new URL(`http://127.0.0.1:${fake.port()}/api/create`),
        { serverName: "the model server", body: "{}" },
      );
      await settle();

      expect(fake.hits()).toHaveLength(0);
      expect(answerTimers()).toHaveLength(0);
    },
  );
});

describe("browserGoneSignal", () => {
  it("is aborted at once for a response that is already destroyed", () => {
    const res = { destroyed: true } as unknown as Response;

    expect(browserGoneSignal(res).aborted).toBe(true);
  });

  it("aborts when the response closes unfinished, not when it finishes", () => {
    const listeners: (() => void)[] = [];
    const res = {
      destroyed: false,
      writableFinished: false,
      on: (_event: string, listener: () => void) => listeners.push(listener),
    } as unknown as Response;
    const signal = browserGoneSignal(res);

    const close = (): void => {
      for (const listener of listeners) {
        listener();
      }
    };

    expect(signal.aborted).toBe(false);
    Object.assign(res, { writableFinished: true });
    close();
    expect(signal.aborted).toBe(false);
    Object.assign(res, { writableFinished: false });
    close();
    expect(signal.aborted).toBe(true);
  });
});
