// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import Max from "max-api";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { lastMcpContext, neverRespondToMcp } from "#src/test/mocks/mock-max.ts";
import { isChangedNothing } from "#src/mcp-server/rpc/remote-script/forwarded/changed-nothing.ts";
import { LINK_CHECK_ROUTE } from "#src/shared/max/contracts/link-check-contract.ts";
import { setTimeoutForTesting } from "../../helpers/request-overrides/tool-timeouts.ts";
import { callLiveApi } from "../../max-api-adapter.ts";
import {
  clearNodeRoutes,
  handleNodeRequest,
} from "../node-request-protocol.ts";
import {
  isLinkDown,
  LINK_DOWN_ADVICE,
  LINK_RECHECK_MS,
  linkDownCause,
  recheckLinkAfterTimeout,
  registerLinkCheckRoute,
  startupLinkCheck,
} from "./link-check.ts";

vi.mock(
  import("#src/mcp-server/rpc/remote-script/forwarded/end-undo-step.ts"),
  () => ({ endUndoStep: vi.fn(async () => {}) }),
);

/**
 * @returns The tool calls sent to the device so far
 */
function sentToolCalls(): unknown[][] {
  return vi
    .mocked(Max.outlet)
    .mock.calls.filter(([name]) => name === "mcp_request");
}

/** Answer the link check as the device would. */
async function answerLinkCheck(): Promise<void> {
  await handleNodeRequest(
    "id",
    JSON.stringify({ route: LINK_CHECK_ROUTE, args: {} }),
  );
}

/** Mark the link down, as a startup check the device ignored would. */
async function startWithLinkDown(): Promise<void> {
  vi.useFakeTimers();
  clearNodeRoutes();
  registerLinkCheckRoute();

  const startup = startupLinkCheck(1000);

  await vi.advanceTimersByTimeAsync(1000);
  await startup;
  vi.mocked(Max.outlet).mockClear();
}

describe("a tool call when the device didn't answer at startup", () => {
  beforeEach(startWithLinkDown);

  afterEach(() => {
    vi.useRealTimers();
  });

  it("is refused, unsent, once the device stays silent", async () => {
    expect(isLinkDown()).toBe(true);
    expect(linkDownCause()).toBe("startup");

    const call = callLiveApi("ppal-read-live-set", {});

    await vi.advanceTimersByTimeAsync(LINK_RECHECK_MS);

    const response = await call;

    expect(response.isError).toBe(true);
    expect(response.content[0]?.text).toBe(
      `Not run: Producer Pal's device isn't answering its server. ${LINK_DOWN_ADVICE} ` +
        "If Live is just busy, wait and retry. Nothing changed.",
    );
    expect(isChangedNothing(response)).toBe(true);
    expect(Max.outlet).toHaveBeenCalledWith("config", "linkCheck", 1);
    expect(sentToolCalls()).toStrictEqual([]);
  });

  it("is sent once the device answers, with no ping after that", async () => {
    void callLiveApi("ppal-read-live-set", {});
    await vi.advanceTimersByTimeAsync(0);
    vi.mocked(Max.outlet).mockClear();
    await answerLinkCheck();
    await vi.advanceTimersByTimeAsync(0);

    expect(isLinkDown()).toBe(false);
    expect(linkDownCause()).toBeNull();
    expect(sentToolCalls()).toHaveLength(1);

    vi.mocked(Max.outlet).mockClear();
    void callLiveApi("ppal-read-live-set", {});
    await vi.advanceTimersByTimeAsync(0);

    expect(Max.outlet).not.toHaveBeenCalledWith("config", "linkCheck", 1);
    expect(sentToolCalls()).toHaveLength(1);
  });
});

describe("a tool call after another one timed out", () => {
  beforeEach(async () => {
    vi.useFakeTimers();
    clearNodeRoutes();
    registerLinkCheckRoute();
    // Clear whatever an earlier test left.
    await handleNodeRequest(
      "id",
      JSON.stringify({ route: LINK_CHECK_ROUTE, args: {} }),
    );
    setTimeoutForTesting(1000);
    neverRespondToMcp();
    vi.mocked(Max.outlet).mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /**
   * Make a call and let it time out.
   *
   * @returns The timed-out call's answer
   */
  async function timedOutCall(): Promise<string> {
    const call = callLiveApi("ppal-read-live-set", {});

    await vi.advanceTimersByTimeAsync(1000);

    const response = await call;

    return JSON.stringify(response.content);
  }

  it("is refused once the device also ignores the ping", async () => {
    await expect(timedOutCall()).resolves.toContain("timed out after 1000ms");
    expect(Max.outlet).toHaveBeenCalledWith("config", "linkCheck", 1);
    expect(isLinkDown()).toBe(false);

    await vi.advanceTimersByTimeAsync(LINK_RECHECK_MS);

    expect(isLinkDown()).toBe(true);
    expect(linkDownCause()).toBe("timeout");

    const next = callLiveApi("ppal-read-live-set", {});

    await vi.advanceTimersByTimeAsync(LINK_RECHECK_MS);

    const refusal = await next;

    expect(refusal.content[0]?.text).toBe(
      "Not run: Live is still busy with an earlier call. Wait and retry. " +
        "Nothing changed. If it never clears, check that Live's audio isn't off.",
    );
    expect(isChangedNothing(refusal)).toBe(true);
    expect(sentToolCalls()).toHaveLength(1);
  });

  it("keeps leading with busy while the device stays silent, until it answers", async () => {
    await timedOutCall();
    await vi.advanceTimersByTimeAsync(LINK_RECHECK_MS);

    const refused = callLiveApi("ppal-read-live-set", {});

    await vi.advanceTimersByTimeAsync(LINK_RECHECK_MS);

    const refusal = await refused;

    expect(refusal.content[0]?.text).toContain("still busy");
    expect(linkDownCause()).toBe("timeout");

    await answerLinkCheck();

    expect(linkDownCause()).toBeNull();
    expect(isLinkDown()).toBe(false);
  });

  it("is sent as usual when the device answers the ping", async () => {
    await timedOutCall();
    await handleNodeRequest(
      "id",
      JSON.stringify({ route: LINK_CHECK_ROUTE, args: {} }),
    );
    await vi.advanceTimersByTimeAsync(LINK_RECHECK_MS);

    expect(isLinkDown()).toBe(false);
    expect(linkDownCause()).toBeNull();

    void callLiveApi("ppal-read-live-set", {});
    await vi.advanceTimersByTimeAsync(0);

    expect(sentToolCalls()).toHaveLength(2);
  });
});

describe("a missed check after a timeout, on a link down since startup", () => {
  beforeEach(startWithLinkDown);

  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps the startup reason, so the refusal still leads with the audio advice", async () => {
    recheckLinkAfterTimeout();
    await vi.advanceTimersByTimeAsync(LINK_RECHECK_MS);

    expect(linkDownCause()).toBe("startup");

    const call = callLiveApi("ppal-read-live-set", {});

    await vi.advanceTimersByTimeAsync(LINK_RECHECK_MS);

    const refusal = await call;

    expect(refusal.content[0]?.text).toContain(LINK_DOWN_ADVICE);
  });
});

describe("the link check's time, for a call on a link that looked down", () => {
  beforeEach(startWithLinkDown);

  afterEach(() => {
    vi.useRealTimers();
  });

  it("is never more than a shorter call timeout", async () => {
    let settled = false;
    const call = callLiveApi("ppal-read-live-set", {}, { timeoutMs: 1000 });

    void call.finally(() => (settled = true));
    await vi.advanceTimersByTimeAsync(999);

    expect(settled).toBe(false);

    await vi.advanceTimersByTimeAsync(1);

    expect(settled).toBe(true);

    const refusal = await call;

    expect(JSON.stringify(refusal.content)).toContain(
      "If Live is just busy, wait and retry.",
    );
  });

  it("comes out of the call's timeout, which the timeout answer still states", async () => {
    neverRespondToMcp();

    const call = callLiveApi("ppal-read-live-set", {}, { timeoutMs: 5000 });

    await vi.advanceTimersByTimeAsync(2000);
    await answerLinkCheck();
    await vi.advanceTimersByTimeAsync(0);

    expect(lastMcpContext()?.timeoutMs).toBe(3000);

    await vi.advanceTimersByTimeAsync(3000);

    const timedOut = await call;

    expect(timedOut.content[0]?.text).toContain(
      "timed out after 5000ms (2000ms of it waiting to be sent).",
    );
  });

  it.each([
    ["answers late", 0],
    ["answers past the limit, from timer lag", 600],
  ])(
    "leaves too little to run the call when the device %s",
    async (_case, lagMs) => {
      const call = callLiveApi("ppal-read-live-set", {}, { timeoutMs: 2000 });

      await vi.advanceTimersByTimeAsync(1900);
      vi.setSystemTime(Date.now() + lagMs);
      await answerLinkCheck();

      const refusal = await call;

      expect(refusal.content[0]?.text).toBe(
        `Not run: waited ${lagMs > 0 ? 2 : 1.9}s for Producer Pal's device ` +
          "to answer and ran out of time. Nothing changed; retry it.",
      );
      expect(isChangedNothing(refusal)).toBe(true);
      expect(sentToolCalls()).toStrictEqual([]);
    },
  );

  it("ends when the caller disconnects, without sending the call", async () => {
    const controller = new AbortController();
    const call = callLiveApi(
      "ppal-read-live-set",
      {},
      { signal: controller.signal },
    );

    await vi.advanceTimersByTimeAsync(500);
    controller.abort();

    const response = await call;

    expect(response.content[0]?.text).toBe(
      "Not run: the caller disconnected before its turn. Nothing changed.",
    );
    expect(isChangedNothing(response)).toBe(true);
    expect(sentToolCalls()).toStrictEqual([]);
  });
});
