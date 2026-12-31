// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { inOrderFetch } from "../mcp/in-order-fetch.ts";

const URL = "http://localhost:3350/mcp";

/** The requests sent so far, each with the means to answer or fail it. */
let sent: {
  body: unknown;
  answer: () => void;
  /** Headers now, and a body that never ends: a tool still running */
  startAnswering: () => void;
  fail: (error: Error) => void;
}[];

const bodies = (): unknown[] => sent.map((request) => request.body);

/** Let everything that is ready to run do so, without time passing. */
const flush = (): Promise<unknown> => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
  sent = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise((resolve, reject) => {
          sent.push({
            body: init.body,
            answer: () => resolve(new Response(init.body as string)),
            startAnswering: () => resolve(new Response(new ReadableStream())),
            fail: reject,
          });
        }),
    ),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("inOrderFetch", () => {
  it("sends each request once the server answers the one before", async () => {
    const send = inOrderFetch();
    const change = send(URL, { body: "change" });
    const play = send(URL, { body: "play" });

    void send(URL, { body: "read" });
    await flush();
    expect(bodies()).toStrictEqual(["change"]);

    sent[0]?.answer();
    await flush();
    expect(bodies()).toStrictEqual(["change", "play"]);

    sent[1]?.answer();
    await flush();
    expect(bodies()).toStrictEqual(["change", "play", "read"]);

    // Each caller gets its own answer.
    const answers = await Promise.all([change, play]);

    expect(await Promise.all(answers.map((r) => r.text()))).toStrictEqual([
      "change",
      "play",
    ]);
  });

  it("doesn't wait for a call still running to finish", async () => {
    const send = inOrderFetch();

    void send(URL, { body: "long play" });
    void send(URL, { body: "read" });
    await flush();

    sent[0]?.startAnswering();
    await flush();
    expect(bodies()).toStrictEqual(["long play", "read"]);
  });

  it("carries on after a request that fails", async () => {
    const send = inOrderFetch();
    const failed = send(URL, { body: "first" }).catch(
      (error: unknown) => error,
    );

    void send(URL, { body: "second" });
    await flush();

    sent[0]?.fail(new Error("connection reset"));
    expect(await failed).toStrictEqual(new Error("connection reset"));
    await flush();
    expect(bodies()).toStrictEqual(["first", "second"]);
  });

  it("stops waiting on a request the server never answers", async () => {
    const send = inOrderFetch();

    void send(URL, { body: "lost" });
    void send(URL, { body: "next" });
    void send(URL, { body: "last" });

    await vi.advanceTimersByTimeAsync(900);
    expect(bodies()).toStrictEqual(["lost"]);

    // Only the one behind it: the last still waits its turn.
    await vi.advanceTimersByTimeAsync(200);
    expect(bodies()).toStrictEqual(["lost", "next"]);

    sent[1]?.answer();
    await flush();
    expect(bodies()).toStrictEqual(["lost", "next", "last"]);
  });

  it("doesn't make one client wait for another", async () => {
    void inOrderFetch()(URL, { body: "a" });
    void inOrderFetch()(URL, { body: "b" });

    await flush();
    expect(bodies()).toStrictEqual(["a", "b"]);
  });
});
