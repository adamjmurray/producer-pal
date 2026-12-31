// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  remoteScriptAnswers,
  waitForRemoteScript,
} from "../remote-script-answers.ts";

vi.mock(
  import("#src/mcp-server/rpc/remote-script/remote-script-client.ts"),
  () => ({ resolveRemoteScriptPort: vi.fn(async () => 3349) }),
);

describe("remote-script-answers", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("answers whether /ping succeeded", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true });
    expect(await remoteScriptAnswers()).toBe(true);
    expect(fetchMock.mock.lastCall?.[0]).toBe("http://127.0.0.1:3349/ping");

    fetchMock.mockResolvedValueOnce({ ok: false });
    expect(await remoteScriptAnswers()).toBe(false);

    fetchMock.mockRejectedValueOnce(new Error("ECONNREFUSED"));
    expect(await remoteScriptAnswers()).toBe(false);
  });

  it("waits until the script answers", async () => {
    fetchMock
      .mockRejectedValueOnce(new Error("ECONNREFUSED"))
      .mockResolvedValue({ ok: true });

    const waited = waitForRemoteScript();

    await vi.runAllTimersAsync();
    await waited;

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("gives up after 15 seconds", async () => {
    fetchMock.mockRejectedValue(new Error("ECONNREFUSED"));

    const waited = waitForRemoteScript();

    await vi.advanceTimersByTimeAsync(15_500);
    await waited;

    expect(fetchMock).toHaveBeenCalled();
  });
});
