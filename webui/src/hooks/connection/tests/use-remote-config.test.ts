// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from "@testing-library/preact";
import { waitForHookState } from "#webui/test-utils/async-test-helpers";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { type McpStatus } from "#webui/hooks/connection/use-mcp-connection";
import { useRemoteConfig } from "#webui/hooks/connection/use-remote-config";
import {
  mockConfigResponse,
  setupRemoteConfigHook,
} from "./use-remote-config-test-helpers";

// Holds POST #1 pending so the caller can settle it AFTER POST #2 has run.
// Later POSTs succeed, and every refetch answers with stale server state
// (still reflecting POST #1's intent of true) — so if the supersede guard
// fails, the revert writes `true` back over POST #2's optimistic `false`.
function mockSupersededFirstPost(settlement: "failure" | "rejection"): {
  settlePost1: () => void;
  refetches: { count: number };
} {
  let settlePost1!: () => void;
  const post1Pending = new Promise<Response>((resolve, reject) => {
    settlePost1 =
      settlement === "failure"
        ? () => resolve({ ok: false, status: 500 } as Response)
        : () => reject(new Error("connection reset"));
  });

  let postCount = 0;
  const refetches = { count: 0 };

  vi.spyOn(globalThis, "fetch").mockImplementation((_url, init) => {
    if ((init as RequestInit | undefined)?.method === "POST") {
      postCount++;

      return postCount === 1
        ? post1Pending
        : Promise.resolve({ ok: true } as Response);
    }

    refetches.count++;

    return Promise.resolve(
      mockConfigResponse({ smallModelMode: false, liveApiEnabled: true }),
    );
  });

  return { settlePost1, refetches };
}

describe("useRemoteConfig", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("defaults serverSmallModelMode to false", () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      mockConfigResponse({ smallModelMode: false }),
    );
    const { result } = renderHook(() => useRemoteConfig("connecting"));

    expect(result.current.serverSmallModelMode).toBe(false);
  });

  it("fetches config on mount", async () => {
    const mockFetch = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(mockConfigResponse({ smallModelMode: true }));

    const { result } = renderHook(() => useRemoteConfig("connecting"));

    await waitForHookState(() => {
      expect(result.current.serverSmallModelMode).toBe(true);
    });
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("/config"),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("re-fetches when mcpStatus changes to connected", async () => {
    const mockFetch = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(mockConfigResponse({ smallModelMode: true }));

    const { result, rerender } = renderHook(
      ({ status }: { status: McpStatus }) => useRemoteConfig(status),
      { initialProps: { status: "connecting" as McpStatus } },
    );

    await waitForHookState(() => {
      expect(result.current.serverSmallModelMode).toBe(true);
    });

    mockFetch.mockResolvedValue(mockConfigResponse({ smallModelMode: false }));
    rerender({ status: "connected" });

    await waitForHookState(() => {
      expect(result.current.serverSmallModelMode).toBe(false);
    });
  });

  it("re-fetches on window focus", async () => {
    const { result } = await setupRemoteConfigHook({ smallModelMode: false });

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      mockConfigResponse({ smallModelMode: true }),
    );

    await act(() => {
      window.dispatchEvent(new Event("focus"));
    });

    await waitForHookState(() => {
      expect(result.current.serverSmallModelMode).toBe(true);
    });
  });

  it("aborts a prior in-flight focus refetch when focus fires again", async () => {
    const signals: AbortSignal[] = [];

    vi.spyOn(globalThis, "fetch").mockImplementation((_url, init) => {
      const signal = (init as RequestInit | undefined)?.signal;

      if (signal) {
        signals.push(signal);
      }

      return Promise.resolve(mockConfigResponse({ smallModelMode: false }));
    });

    renderHook(() => useRemoteConfig("connecting"));

    // Two focus events back-to-back: the second must abort the first focus
    // controller before starting its own, so rapid refocus can't leak
    // controllers (cleanup alone only aborts the last one).
    await act(() => {
      window.dispatchEvent(new Event("focus"));
    });
    await act(() => {
      window.dispatchEvent(new Event("focus"));
    });

    // Last two signals are the two focus refetches; the earlier one is aborted.
    expect(signals.at(-2)?.aborted).toBe(true);
    expect(signals.at(-1)?.aborted).toBe(false);
  });

  it("POSTs to config endpoint when postSmallModelMode called", async () => {
    const { result } = await setupRemoteConfigHook({ smallModelMode: false });

    const mockFetch = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(mockConfigResponse({ smallModelMode: true }));

    await act(() => {
      result.current.postSmallModelMode(true);
    });

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("/config"),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ smallModelMode: true }),
      }),
    );
  });

  it("keeps default state when response is not ok", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: false,
    } as Response);

    const { result } = renderHook(() => useRemoteConfig("connected"));

    // Wait for the fetch to resolve, then verify state stayed at default
    await waitForHookState(() => {
      expect(result.current.serverSmallModelMode).toBe(false);
    });
  });

  it("handles fetch error on mount gracefully", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Network error"));

    const { result } = renderHook(() => useRemoteConfig("connected"));

    // Should stay at default, not throw
    await waitForHookState(() => {
      expect(result.current.serverSmallModelMode).toBe(false);
    });
  });

  it("defaults serverLiveApiEnabled to false", () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      mockConfigResponse({ smallModelMode: false }),
    );
    const { result } = renderHook(() => useRemoteConfig("connecting"));

    expect(result.current.serverLiveApiEnabled).toBe(false);
  });

  it("fetches serverLiveApiEnabled on mount", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      mockConfigResponse({ smallModelMode: false, liveApiEnabled: true }),
    );

    const { result } = renderHook(() => useRemoteConfig("connecting"));

    await waitForHookState(() => {
      expect(result.current.serverLiveApiEnabled).toBe(true);
    });
  });

  it("postLiveApiEnabled POSTs the new value, then focus refetch updates serverLiveApiEnabled", async () => {
    const { result } = await setupRemoteConfigHook({
      smallModelMode: false,
      liveApiEnabled: false,
    });

    const mockFetch = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        mockConfigResponse({ smallModelMode: false, liveApiEnabled: true }),
      );

    await act(async () => {
      await result.current.postLiveApiEnabled(true);
    });

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("/config"),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ liveApiEnabled: true }),
      }),
    );
    expect(result.current.serverLiveApiEnabled).toBe(true);

    // Focus refetch picks up a device-side change (server now reports false again)
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      mockConfigResponse({ smallModelMode: false, liveApiEnabled: false }),
    );

    await act(() => {
      window.dispatchEvent(new Event("focus"));
    });

    await waitForHookState(() => {
      expect(result.current.serverLiveApiEnabled).toBe(false);
    });
  });

  it("reads and posts sampleAudioEnabled", async () => {
    const { result } = await setupRemoteConfigHook({
      smallModelMode: false,
      liveApiEnabled: false,
    });
    const mockFetch = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(mockConfigResponse({ sampleAudioEnabled: false }));

    await act(async () => {
      await result.current.postSampleAudioEnabled(true);
    });

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("/config"),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ sampleAudioEnabled: true }),
      }),
    );
    expect(result.current.serverSampleAudioEnabled).toBe(true);

    await act(() => {
      window.dispatchEvent(new Event("focus"));
    });
    await waitForHookState(() => {
      expect(result.current.serverSampleAudioEnabled).toBe(false);
    });
  });

  it("postLiveApiEnabled resolves even when fetch rejects", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Network error"));

    const { result } = renderHook(() => useRemoteConfig("connected"));

    await act(async () => {
      await expect(
        result.current.postLiveApiEnabled(true),
      ).resolves.toBeUndefined();
    });
  });

  it("postLiveApiEnabled reverts optimistic state when POST returns non-OK", async () => {
    // Initial fetch resolves with liveApiEnabled=false so the hook seeds.
    const { result } = await setupRemoteConfigHook({
      smallModelMode: false,
      liveApiEnabled: false,
    });

    // POST returns 400; refetch revert returns the authoritative server
    // state (still false). The optimistic update flips to true then snaps
    // back when the refetch resolves.
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    vi.spyOn(globalThis, "fetch").mockImplementation((_url, init) => {
      if ((init as RequestInit | undefined)?.method === "POST") {
        return Promise.resolve({ ok: false, status: 400 } as Response);
      }

      return Promise.resolve(
        mockConfigResponse({ smallModelMode: false, liveApiEnabled: false }),
      );
    });

    await act(async () => {
      await result.current.postLiveApiEnabled(true);
    });

    expect(consoleSpy).toHaveBeenCalledWith(
      expect.stringContaining("returned 400"),
    );
    expect(result.current.serverLiveApiEnabled).toBe(false);
  });

  // Both failure channels: a POST that resolves non-OK, and one that rejects
  // outright (offline, connection reset). Neither may revert over a newer POST.
  it.each([
    {
      what: "skips failure revert when a newer POST has been initiated",
      settlement: "failure" as const,
      consoleArgs: [expect.stringContaining("skipping revert")],
    },
    {
      what: "skips the revert when a rejected POST has already been superseded",
      settlement: "rejection" as const,
      consoleArgs: [
        expect.stringContaining("skipping revert; newer request in flight"),
        expect.anything(),
      ],
    },
  ])("$what", async ({ settlement, consoleArgs }) => {
    const { result } = await setupRemoteConfigHook({
      smallModelMode: false,
      liveApiEnabled: false,
    });

    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const { settlePost1, refetches } = mockSupersededFirstPost(settlement);

    let post1Promise!: Promise<void>;

    await act(() => {
      post1Promise = result.current.postLiveApiEnabled(true);
    });
    expect(result.current.serverLiveApiEnabled).toBe(true);

    await act(async () => {
      await result.current.postLiveApiEnabled(false);
    });
    expect(result.current.serverLiveApiEnabled).toBe(false);

    await act(async () => {
      settlePost1();
      await post1Promise;
    });

    expect(refetches.count).toBe(0);
    expect(result.current.serverLiveApiEnabled).toBe(false);
    expect(consoleSpy).toHaveBeenCalledWith(...consoleArgs);
  });

  it("reverts a failed POST even when a non-applying GET fired while it was in flight", async () => {
    // Regression: fetchConfig used to bump the shared sequence at call time, so
    // an intervening GET that applied nothing (aborted focus/reconnect refetch,
    // or a non-OK response) still consumed a sequence and made the pending POST
    // look superseded — its failure-revert was skipped and the server-rejected
    // optimistic value stuck. Ownership is now claimed only when a GET actually
    // applies, so the POST stays owner and reverts.
    const { result } = await setupRemoteConfigHook({
      smallModelMode: false,
      liveApiEnabled: false,
    });

    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    // Hold the POST so a GET can fire — and bump the shared sequence — while it
    // is still pending.
    let resolvePost!: (r: Response) => void;
    const postPending = new Promise<Response>((resolve) => {
      resolvePost = resolve;
    });

    let getCount = 0;

    vi.spyOn(globalThis, "fetch").mockImplementation((_url, init) => {
      if ((init as RequestInit | undefined)?.method === "POST") {
        return postPending;
      }

      getCount++;

      // The intervening focus GET (1st) is non-OK → applies nothing but bumps
      // the sequence; the revert refetch (2nd) returns authoritative state.
      return getCount === 1
        ? Promise.resolve({ ok: false } as Response)
        : Promise.resolve(
            mockConfigResponse({
              smallModelMode: false,
              liveApiEnabled: false,
            }),
          );
    });

    let postPromise!: Promise<void>;

    await act(() => {
      postPromise = result.current.postLiveApiEnabled(true);
    });
    expect(result.current.serverLiveApiEnabled).toBe(true); // optimistic

    // A focus refetch fires while the POST is in flight, consuming a sequence
    // without applying any state.
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
      await Promise.resolve();
    });

    // Fail the POST: its revert must NOT be suppressed by the non-applying GET.
    await act(async () => {
      resolvePost({ ok: false, status: 400 } as Response);
      await postPromise;
    });

    expect(result.current.serverLiveApiEnabled).toBe(false); // reverted
    expect(consoleSpy).toHaveBeenCalledWith(
      expect.stringContaining("reverting"),
    );
  });

  it("reports serverNotation as unknown until the first answer lands", async () => {
    // Unlike the booleans, notation must not start at a provisional default: a
    // new conversation locks the notation it sees at its first send, so a guess
    // here would lock the wrong grammar for that conversation's whole life.
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      mockConfigResponse({ smallModelMode: false }),
    );
    const { result } = renderHook(() => useRemoteConfig("connecting"));

    expect(result.current.serverNotation).toBeNull();

    // A response with no notation field IS an answer: fall back to the default.
    await waitForHookState(() =>
      expect(result.current.serverNotation).toBe("barbeat"),
    );
  });

  it("resolves serverNotation to the default when /config is unreachable", async () => {
    // A consumer that waits for a known notation (the chat's first-send gate)
    // would park forever if a dead server left it null.
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));

    const { result } = renderHook(() => useRemoteConfig("connecting"));

    await waitForHookState(() =>
      expect(result.current.serverNotation).toBe("barbeat"),
    );
  });

  it("resolves serverNotation to the default when /config returns non-OK", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: false,
      status: 500,
      json: () => Promise.resolve({}),
    } as Response);

    const { result } = renderHook(() => useRemoteConfig("connecting"));

    await waitForHookState(() =>
      expect(result.current.serverNotation).toBe("barbeat"),
    );
  });

  it("leaves serverNotation unknown when the request was aborted", async () => {
    // An abort is not an answer — we tore the request down — so it must not
    // resolve the notation to a default that a later, real answer would replace.
    vi.spyOn(globalThis, "fetch").mockImplementation((_url, init) => {
      const signal = (init as RequestInit | undefined)?.signal;

      return new Promise((_resolve, reject) => {
        signal?.addEventListener("abort", () => reject(new Error("aborted")));
      });
    });

    const { result, unmount } = renderHook(() => useRemoteConfig("connecting"));

    await act(async () => {
      unmount();
      await Promise.resolve();
    });

    expect(result.current.serverNotation).toBeNull();
  });

  it("fetches serverNotation on mount", async () => {
    const { result } = await setupRemoteConfigHook({ notation: "midi-json" });

    expect(result.current.serverNotation).toBe("midi-json");
  });

  it("falls back to barbeat when the server reports an invalid notation", async () => {
    const { result } = await setupRemoteConfigHook({ notation: "midi-json" });

    // A later fetch returns an unrecognized value (e.g. a future notation this
    // build doesn't know): the hook ignores it and falls back to the default
    // rather than storing junk.
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      mockConfigResponse({ notation: "bogus" }),
    );

    await act(() => {
      window.dispatchEvent(new Event("focus"));
    });

    await waitForHookState(() => {
      expect(result.current.serverNotation).toBe("barbeat");
    });
  });

  it("postNotation POSTs the new value and updates serverNotation", async () => {
    const { result } = await setupRemoteConfigHook({ notation: "barbeat" });

    const mockFetch = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(mockConfigResponse({ notation: "stark" }));

    await act(() => {
      result.current.postNotation("stark");
    });

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("/config"),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ notation: "stark" }),
      }),
    );
    expect(result.current.serverNotation).toBe("stark");
  });

  it("ignores a stale config fetch that resolves after a newer one", async () => {
    // Two overlapping GETs: the mount fetch is held so it resolves LAST with
    // stale data, while the reconnect fetch resolves first with fresh data. The
    // stale arrival must not clobber the fresher state — the GET path is now
    // sequence-guarded like the POST path.
    let resolveStale!: (r: Response) => void;
    const stale = new Promise<Response>((resolve) => {
      resolveStale = resolve;
    });
    let callCount = 0;

    vi.spyOn(globalThis, "fetch").mockImplementation(() => {
      callCount++;

      // First call = mount fetch (held, stale); later = reconnect fetch (fresh).
      return callCount === 1
        ? stale
        : Promise.resolve(mockConfigResponse({ notation: "stark" }));
    });

    const { result, rerender } = renderHook(
      ({ status }: { status: McpStatus }) => useRemoteConfig(status),
      { initialProps: { status: "connecting" as McpStatus } },
    );

    // Reconnect triggers the fresh fetch, which resolves first and wins.
    rerender({ status: "connected" });
    await waitForHookState(() =>
      expect(result.current.serverNotation).toBe("stark"),
    );

    // The held mount fetch now resolves with older data — it must be dropped.
    await act(async () => {
      resolveStale(mockConfigResponse({ notation: "barbeat" }));
      await Promise.resolve();
    });

    expect(result.current.serverNotation).toBe("stark");
  });

  it("cleans up focus listener on unmount", () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      mockConfigResponse({ smallModelMode: false }),
    );
    const removeSpy = vi.spyOn(window, "removeEventListener");

    const { unmount } = renderHook(() => useRemoteConfig("connecting"));

    unmount();

    expect(removeSpy).toHaveBeenCalledWith("focus", expect.any(Function));
  });
});
