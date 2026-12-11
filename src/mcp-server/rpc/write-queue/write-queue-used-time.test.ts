// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Time a call used before it reached the queue (the server's link check).

import { afterEach, describe, expect, it, vi } from "vitest";
import { isChangedNothing } from "#src/mcp-server/rpc/remote-script/forwarded/changed-nothing.ts";
import {
  READ,
  TIMEOUT_MS,
  WRITE,
  setup,
  settle,
} from "./write-queue-test-helpers.ts";
import { MIN_RUN_BUDGET_MS } from "./write-queue.ts";

vi.mock(import("../../node-for-max-logger.ts"), () => ({
  nodeInfo: vi.fn(),
  nodeError: vi.fn(),
}));

afterEach(() => {
  vi.useRealTimers();
});

describe("withWriteQueue, with time used before the queue", () => {
  it("counts time used before the queue toward a call's timeout", async () => {
    vi.useFakeTimers();
    const { call, sent } = setup();
    const read = call(READ, {}, {}, 2000);
    const first = call(WRITE, {}, {}, 1000);
    const second = call(WRITE, {}, {}, 3000);

    await settle();
    vi.advanceTimersByTime(4000);
    sent[1]?.answer();
    await first;
    await settle();

    expect(sent.map((s) => [s.tool, s.queuedMs])).toStrictEqual([
      [READ, 2000],
      [WRITE, 1000],
      [WRITE, 7000],
    ]);

    sent[0]?.answer();
    sent[2]?.answer();
    await Promise.all([read, second]);
  });

  it("gives up on a queued write sooner for time used before the queue", async () => {
    vi.useFakeTimers();
    const { call, sent } = setup();
    const first = call(WRITE, {});
    const second = call(WRITE, {}, {}, 10_000);

    await settle();
    vi.advanceTimersByTime(TIMEOUT_MS - 10_000 - MIN_RUN_BUDGET_MS);

    const answer = await second;

    // Only the queue wait is named, not the time used before it.
    expect(answer.content[0]?.text).toContain(
      "waited 30s for other Producer Pal writes to finish",
    );

    sent[0]?.answer();
    await first;
    await settle();
    expect(sent).toHaveLength(1);
  });

  it.each([READ, WRITE])(
    "refuses %s, unsent, with less than the least run time left",
    async (tool) => {
      const { call, sent } = setup();
      const answer = await call(tool, {}, { timeoutMs: 2000 }, 1990);

      expect(answer.content[0]?.text).toBe(
        "Not run: waited 2s for Producer Pal's device to answer and ran out of " +
          "time. Nothing changed; retry it.",
      );
      expect(isChangedNothing(answer)).toBe(true);
      expect(sent).toHaveLength(0);

      // A refused write holds nothing.
      const next = call(WRITE, {});

      await settle();
      expect(sent).toHaveLength(1);
      sent[0]?.answer();
      await next;
    },
  );

  it("never reports more time used than the call's limit", async () => {
    const { call, sent } = setup();
    const answer = await call(WRITE, {}, { timeoutMs: 2000 }, 2500);

    expect(answer.content[0]?.text).toMatch(/^Not run: waited 2s /);
    expect(sent).toHaveLength(0);
  });

  it("sends a call that still has the least run time left", async () => {
    const { call, sent } = setup();
    const write = call(WRITE, {}, { timeoutMs: 2000 }, 1000);

    await settle();
    expect(sent.map((s) => s.queuedMs)).toStrictEqual([1000]);
    sent[0]?.answer();
    await write;
  });

  it("sends a call with none used, however short its timeout", async () => {
    const { call, sent } = setup();
    const write = call(WRITE, {}, { timeoutMs: 1 });

    await settle();
    expect(sent.map((s) => s.queuedMs)).toStrictEqual([0]);
    sent[0]?.answer();
    await write;
  });
});
