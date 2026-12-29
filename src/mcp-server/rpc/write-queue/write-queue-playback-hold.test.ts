// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// A stop doesn't wait for a playback hold (a play that answers once it has
// stopped, or wait-for-stop) to answer. It still waits for everything else.

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  READ,
  type Sent,
  setup,
  settle,
  TIMEOUT_MS,
  timedOutAnswer,
  WRITE,
} from "./write-queue-test-helpers.ts";
import {
  isPlaybackHold,
  skipsPlaybackHold,
  startsPlayback,
} from "./write-calls.ts";
import { type AfterWrite } from "./write-queue.ts";
import { type McpResponse } from "#src/mcp-server/max-api-adapter.ts";
import { type RequestOverrides } from "#src/mcp-server/helpers/request-overrides/request-overrides.ts";

const PLAYBACK = "ppal-playback";
const PLAY = { action: "play-arrangement", endTime: "9|1" };
const SECOND_PLAY = { action: "play-scene", path: "s0", endAfter: "4bar" };
const STOP = { action: "stop" };
/** Held like a read: it leaves the Set alone and holds nothing. */
const LAUNCH = { action: "play-session-clips", path: "t0/s0" };

interface Harness {
  sent: Sent[];
  /** What reached V8, in order: the playback action, or the tool */
  order: () => string[];
  playback: (
    args: object,
    overrides?: RequestOverrides,
    usedMs?: number,
  ) => Promise<McpResponse>;
  other: (tool: string, signal?: AbortSignal) => Promise<McpResponse>;
  /** Answer the call V8 got at an index, then let the queue react */
  answer: (index: number, response?: McpResponse) => Promise<void>;
}

let open: Harness | null = null;

/**
 * A queue in front of a stand-in V8. The test's end answers whatever is left,
 * so the next test starts with an empty queue.
 * @param afterWrite - The queue's afterWrite hook, if any
 * @returns The harness
 */
function harness(afterWrite?: AfterWrite): Harness {
  const { call, sent } = setup(afterWrite);

  open = {
    sent,
    order: () =>
      sent.map(({ tool, args }) =>
        tool === PLAYBACK ? (args as { action: string }).action : tool,
      ),
    playback: (args, overrides, usedMs) =>
      call(PLAYBACK, args, overrides, usedMs),
    other: (tool, signal) => call(tool, {}, { signal }),
    answer: async (index, response) => {
      sent[index]?.answer(response);
      await settle();
    },
  };

  return open;
}

/**
 * @param answer - A call's answer
 * @returns Whether it has come
 */
async function answered(answer: Promise<McpResponse>): Promise<boolean> {
  let done = false;

  void answer.then(() => (done = true));
  await settle();

  return done;
}

afterEach(async () => {
  for (let index = 0; index < (open?.sent.length ?? 0); index++) {
    await open?.answer(index);
  }

  vi.useRealTimers();
});

describe("withWriteQueue playback holds", () => {
  it.each([
    PLAY,
    SECOND_PLAY,
    { action: "play-arrangement", endAfter: "4bar" },
    { action: "play-session-clips", path: "t0/s0", endAfter: "4bar" },
    { action: "wait-for-stop" },
  ])("sends a stop beside %j, right after it", async (hold) => {
    const { order, playback } = harness();

    void playback(hold);
    void playback(STOP);
    await settle();

    expect(order()).toStrictEqual([hold.action, "stop"]);
  });

  it.each([
    [WRITE, {}],
    [PLAYBACK, { action: "play-arrangement" }],
    [PLAYBACK, { action: "play-scene", path: "s0" }],
    // Its clips may not have fired yet.
    [PLAYBACK, { action: "play-session-clips-synced", endAfter: "4bar" }],
  ])("holds a stop behind %s %j", async (tool, args) => {
    const { call, sent } = setup();

    void call(tool, args);
    const stop = call(PLAYBACK, STOP);

    await settle();
    expect(sent).toHaveLength(1);

    sent[0]?.answer();
    await settle();
    expect(sent).toHaveLength(2);

    sent[1]?.answer();
    await stop;
  });

  it("holds stop-all-session-clips, a play and a write behind a hold", async () => {
    const { answer, order, other, playback } = harness();

    void playback(PLAY);
    void playback({ action: "stop-all-session-clips" });
    void playback({ action: "play-arrangement" });
    void other(WRITE);
    await settle();
    expect(order()).toStrictEqual(["play-arrangement"]);

    await answer(0);
    expect(order().slice(1)).toStrictEqual([
      "stop-all-session-clips",
      "play-arrangement",
    ]);
  });

  it("keeps a stop behind a write that arrived before it", async () => {
    const { answer, order, other, playback } = harness();

    void playback(PLAY);
    void other(WRITE);
    // V8 has the hold by the time the stop arrives.
    await settle();
    void playback(STOP);
    await settle();
    expect(order()).toStrictEqual(["play-arrangement"]);

    await answer(0);
    expect(order()).toStrictEqual(["play-arrangement", WRITE]);

    await answer(1);
    expect(order()).toStrictEqual(["play-arrangement", WRITE, "stop"]);
  });

  it("sends the stop once the write ahead of it leaves the queue", async () => {
    const { order, other, playback } = harness();
    const caller = new AbortController();

    void playback(PLAY);
    void other(WRITE, caller.signal);
    void playback(STOP);
    await settle();
    expect(order()).toStrictEqual(["play-arrangement"]);

    caller.abort();
    await settle();
    expect(order()).toStrictEqual(["play-arrangement", "stop"]);
  });

  it("sends a queued play before the stop that arrived after it", async () => {
    const { answer, order, playback } = harness();

    void playback(PLAY);
    void playback(SECOND_PLAY);
    void playback(STOP);
    await settle();
    // Otherwise the second play would start after the stop, and play on.
    expect(order()).toStrictEqual(["play-arrangement"]);

    await answer(0);
    expect(order()).toStrictEqual(["play-arrangement", "play-scene", "stop"]);
  });

  it("sends a clip launch before the stop that arrived after it", async () => {
    const { answer, order, playback } = harness();

    void playback(PLAY);
    void playback(LAUNCH);
    await settle();
    void playback(STOP);
    await settle();
    // Otherwise the clips would start after the stop, and play on.
    expect(order()).toStrictEqual(["play-arrangement"]);

    await answer(0);
    expect(order()).toStrictEqual([
      "play-arrangement",
      "play-session-clips",
      "stop",
    ]);
  });

  it("isn't kept from the hold by a read, or a clip launch sent after it", async () => {
    const { order, other, playback } = harness();

    void playback(PLAY);
    void other(READ);
    void playback(STOP);
    void playback(LAUNCH);
    await settle();
    expect(order()).toStrictEqual(["play-arrangement", "stop"]);
  });

  it.each(["gives up", "leaves"])(
    "sends the stop once the clip launch ahead of it %s",
    async (how) => {
      vi.useFakeTimers();
      const { order, playback } = harness();
      const caller = new AbortController();

      void playback(PLAY);
      void playback(LAUNCH, { timeoutMs: 2000, signal: caller.signal });
      void playback(STOP);
      await settle();
      expect(order()).toStrictEqual(["play-arrangement"]);

      if (how === "leaves") {
        caller.abort();
      } else {
        vi.advanceTimersByTime(1000);
      }

      await settle();
      expect(order()).toStrictEqual(["play-arrangement", "stop"]);
    },
  );

  it("holds a stop behind a write that follows a hold V8 gave no answer to", async () => {
    const { answer, order, other, playback } = harness();
    const { timedOut, finishLate } = timedOutAnswer();

    void playback(PLAY);
    await settle();
    await answer(0, timedOut);
    finishLate(null);
    await settle();

    void other(WRITE);
    await settle();
    void playback(STOP);
    await settle();
    expect(order()).toStrictEqual(["play-arrangement", WRITE]);
  });

  it("holds later calls until both the hold and the stop answer", async () => {
    const { answer, order, other, playback } = harness();

    void playback(PLAY);
    void other(READ);
    void playback(STOP);
    void other("ppal-read-track");
    void other(WRITE);
    await settle();
    expect(order()).toStrictEqual(["play-arrangement", "stop"]);

    // The first read came before the stop, so only the hold keeps it.
    await answer(0);
    expect(order().slice(2)).toStrictEqual([READ]);

    await answer(1);
    expect(order().slice(2)).toStrictEqual([READ, "ppal-read-track", WRITE]);
  });

  it("passes the turn when the stop answers first", async () => {
    const { answer, order, other, playback } = harness();

    void playback(PLAY);
    void playback(STOP);
    void other(WRITE);
    await settle();
    await answer(1);
    expect(order()).toStrictEqual(["play-arrangement", "stop"]);

    await answer(0);
    expect(order()).toStrictEqual(["play-arrangement", "stop", WRITE]);
  });

  it("closes the stop's undo step before the next write", async () => {
    const closeSteps: Array<() => void> = [];
    const afterWrite = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          closeSteps.push(resolve);
        }),
    );
    const { answer, order, other, playback } = harness(afterWrite);
    const stop = { ...STOP, startTime: "5|1" };

    void playback(PLAY);
    void playback(stop);
    void other(WRITE);
    await settle();
    await answer(0);
    await answer(1);
    expect(afterWrite.mock.calls).toStrictEqual([
      [PLAYBACK, PLAY, expect.anything()],
      [PLAYBACK, stop, expect.anything()],
    ]);

    closeSteps[0]?.();
    await settle();
    expect(order()).toHaveLength(2);

    closeSteps[1]?.();
    await settle();
    expect(order()).toStrictEqual(["play-arrangement", "stop", WRITE]);

    await answer(2);
    closeSteps[2]?.();
    await settle();
  });

  it("holds a stop while the undo step of an ended hold is closing", async () => {
    let closeStep = (): void => {};
    const { answer, order, playback } = harness((_tool, args) =>
      args === PLAY
        ? new Promise<void>((resolve) => {
            closeStep = resolve;
          })
        : undefined,
    );

    void playback(PLAY);
    await settle();
    await answer(0);
    void playback(STOP);
    await settle();
    expect(order()).toStrictEqual(["play-arrangement"]);

    closeStep();
    await settle();
    expect(order()).toStrictEqual(["play-arrangement", "stop"]);
  });

  it("runs one stop at a time, and the next if the hold is still there", async () => {
    const { answer, order, playback } = harness();

    void playback(PLAY);
    void playback({ ...STOP, startTime: "not a time" });
    await settle();
    void playback(STOP);
    await settle();
    expect(order()).toStrictEqual(["play-arrangement", "stop"]);

    // Refused, so the play is still holding.
    await answer(1);
    expect(order()).toStrictEqual(["play-arrangement", "stop", "stop"]);
  });

  it("sends a stop beside a hold that timed out but still runs in V8", async () => {
    const { answer, order, other, playback } = harness();
    const { timedOut, finishLate } = timedOutAnswer();
    const play = playback(PLAY);

    await settle();
    await answer(0, timedOut);
    expect(await play).toBe(timedOut);

    void playback(STOP);
    void other(WRITE);
    await settle();
    expect(order()).toStrictEqual(["play-arrangement", "stop"]);

    // Given up on: the stop still has the turn.
    finishLate(null);
    await settle();
    expect(order()).toHaveLength(2);

    await answer(1);
    expect(order()).toStrictEqual(["play-arrangement", "stop", WRITE]);
  });

  it("counts none of the hold's time against the stop, only its own", async () => {
    vi.useFakeTimers();
    const { playback, sent } = harness();

    void playback(PLAY);
    await settle();
    vi.advanceTimersByTime(20_000);
    void playback(STOP, { timeoutMs: TIMEOUT_MS }, 1500);
    await settle();

    expect(sent[1]?.queuedMs).toBe(1500);
    expect(sent[1]?.overrides).toStrictEqual({ timeoutMs: TIMEOUT_MS });
  });

  it("doesn't send a stop whose caller has gone, and leaves the hold be", async () => {
    const { order, playback } = harness();
    const play = playback(PLAY);
    const gone = await playback(STOP, { signal: AbortSignal.abort() });

    expect(gone.content[0]?.text).toMatch(/^Not run: the caller disconnected/);
    expect(order()).toStrictEqual(["play-arrangement"]);
    expect(await answered(play)).toBe(false);
  });
});

describe("startsPlayback", () => {
  it.each([
    [PLAYBACK, LAUNCH, true],
    [PLAYBACK, { action: "stop-session-clips" }, false],
    [PLAYBACK, {}, false],
    [READ, {}, false],
  ])("%s %j: %s", (tool, args, starts) => {
    expect(startsPlayback(tool, args)).toBe(starts);
  });
});

describe("isPlaybackHold and skipsPlaybackHold", () => {
  it.each([
    [PLAYBACK, STOP, false, true],
    // V8 refuses it; it must not count as a hold.
    [PLAYBACK, { ...STOP, endAfter: "1bar" }, false, true],
    [PLAYBACK, PLAY, true, false],
    [PLAYBACK, { action: "stop-all-session-clips" }, false, false],
    [WRITE, {}, false, false],
    ["no-such-tool", {}, false, false],
  ])("%s %j: hold %s, skips %s", (tool, args, hold, skips) => {
    expect(isPlaybackHold(tool, args)).toBe(hold);
    expect(skipsPlaybackHold(tool, args)).toBe(skips);
  });
});
