// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import Max from "max-api";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LINK_CHECK_ROUTE } from "#src/shared/max/contracts/link-check-contract.ts";
import { dispatchNodeRoute } from "../../tests/config-dir-test-helpers.ts";
import {
  isLinkDown,
  linkCheck,
  registerLinkCheckRoute,
  startupLinkCheck,
} from "./link-check.ts";
import { clearNodeRoutes } from "../node-request-protocol.ts";

describe("linkCheck", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    clearNodeRoutes();
    registerLinkCheckRoute();
    vi.mocked(Max.outlet).mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /**
   * Answer the check as the device would.
   *
   * @returns Node's response to the device
   */
  function answer(): ReturnType<typeof dispatchNodeRoute> {
    // The helper reads the first outlet call, which would be the ping.
    vi.mocked(Max.outlet).mockClear();

    return dispatchNodeRoute(LINK_CHECK_ROUTE, {});
  }

  it("asks the device and reports its answer", async () => {
    const check = linkCheck(1000);

    expect(Max.outlet).toHaveBeenCalledWith("config", "linkCheck", 1);

    const response = await answer();

    expect(response).toStrictEqual({ success: true, result: {} });
    await expect(check).resolves.toBe(true);
  });

  it("settles every check in flight with one answer", async () => {
    const checks = [linkCheck(1000), linkCheck(2000)];

    await answer();

    await expect(Promise.all(checks)).resolves.toStrictEqual([true, true]);
  });

  it("reports no answer once the wait runs out", async () => {
    const check = linkCheck(1000);

    await vi.advanceTimersByTimeAsync(1000);

    await expect(check).resolves.toBe(false);

    // A late answer has no one left to tell.
    await expect(answer()).resolves.toStrictEqual({
      success: true,
      result: {},
    });
  });

  it("stops waiting, with no answer, when its signal aborts", async () => {
    const controller = new AbortController();
    const check = linkCheck(1000, controller.signal);

    controller.abort();

    await expect(check).resolves.toBe(false);
  });

  it("doesn't ask when its signal already aborted", async () => {
    await expect(linkCheck(1000, AbortSignal.abort())).resolves.toBe(false);
    expect(Max.outlet).not.toHaveBeenCalled();
  });

  it("clears a startup failure when a later startup check is answered", async () => {
    const missed = startupLinkCheck(1000);

    await vi.advanceTimersByTimeAsync(1000);
    await expect(missed).resolves.toBe(false);
    expect(isLinkDown()).toBe(true);

    const check = startupLinkCheck(1000);

    await answer();

    await expect(check).resolves.toBe(true);
    expect(isLinkDown()).toBe(false);
  });
});
