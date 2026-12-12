// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import {
  type GoogleGenAI,
  type LiveConnectConfig,
  type Session,
} from "@google/genai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  makeMessageDeps,
  msg,
} from "#webui/hooks/voice/gemini/tests/gemini-message-handler-test-helpers";
import {
  closeQuietly,
  openResumableGeminiSession,
  type ResumableSessionContext,
} from "#webui/hooks/voice/gemini/gemini-resumable-session";
import {
  MAX_RESUME_ATTEMPTS,
  RESUME_BACKOFF_MS,
} from "#webui/lib/constants/voice-resume";

/** The connect calls recorded by a makeFakeAi() client, in call order. */
type FakeAiCalls = {
  config: LiveConnectConfig;
  callbacks: Record<string, (arg?: unknown) => void>;
}[];

/**
 * Build a fake GenAI client whose live.connect records each call's config and
 * callbacks and returns a shared fake session. Like @google/genai 3, it hands
 * `setupComplete` to onmessage before connect() resolves.
 * @param closeImpl - Optional session.close implementation (defaults to a spy)
 * @returns The fake ai, the shared session, and the recorded connect calls
 */
function makeFakeAi(closeImpl?: () => void) {
  const session = {
    close: closeImpl ? vi.fn(closeImpl) : vi.fn(),
  } as unknown as Session;
  const calls: FakeAiCalls = [];
  const connect = vi.fn(
    async (params: {
      config: LiveConnectConfig;
      callbacks: Record<string, (arg?: unknown) => void>;
    }) => {
      calls.push({ config: params.config, callbacks: params.callbacks });
      params.callbacks.onmessage?.(msg({ setupComplete: {} }));

      return session;
    },
  );
  const ai = { live: { connect } } as unknown as GoogleGenAI;

  return { ai, session, connect, calls };
}

/**
 * Build a ResumableSessionContext with sensible defaults and spy callbacks.
 * @param ai - The fake GenAI client to drive
 * @param over - Per-test overrides
 * @returns A ResumableSessionContext
 */
function makeCtx(
  ai: GoogleGenAI,
  over: Partial<ResumableSessionContext> = {},
): ResumableSessionContext {
  const { deps } = makeMessageDeps();

  return {
    ai,
    model: "gemini-x",
    voice: "Puck",
    vad: undefined,
    language: undefined,
    functionDeclarations: [],
    deps,
    resumeRef: { current: { handle: null, attempts: 0 } },
    sessionGenRef: { current: 0 },
    isStale: () => false,
    isIntentionalClose: () => false,
    onSession: vi.fn(),
    onDrop: vi.fn(),
    ...over,
  };
}

/**
 * Build a ctx with a stored handle (the common shape across resume tests).
 * @param ai - The fake GenAI client
 * @param overrides - Optional extra ctx overrides
 * @param handle - The stored resumption handle
 * @returns A ResumableSessionContext seeded for a resume scenario
 */
function ctxWithHandle(
  ai: GoogleGenAI,
  overrides: Partial<ResumableSessionContext> = {},
  handle = "h",
): ResumableSessionContext {
  return makeCtx(ai, {
    resumeRef: { current: { handle, attempts: 0 } },
    ...overrides,
  });
}

/**
 * Drive past the linear resume backoff for attempt N.
 * @param attempt - 1-based attempt number
 */
async function flushBackoff(attempt: number): Promise<void> {
  await vi.advanceTimersByTimeAsync(attempt * RESUME_BACKOFF_MS);
}

/**
 * Open a session and drop it via its onclose, letting only the immediate
 * (pre-backoff) handling run — so no resume attempt has fired yet.
 * @param ctx - The context to open with
 * @param calls - The fake client's recorded connect calls
 */
async function openThenClose(
  ctx: ResumableSessionContext,
  calls: FakeAiCalls,
): Promise<void> {
  await openResumableGeminiSession(ctx);
  calls[0]!.callbacks.onclose?.();
  await vi.advanceTimersByTimeAsync(0);
}

/**
 * Open a session, drop it via its onclose, and drive past the backoff so the
 * resume attempt completes.
 * @param ctx - The context to open with
 * @param calls - The fake client's recorded connect calls
 * @param attempt - 1-based attempt number whose backoff to flush
 */
async function openThenResume(
  ctx: ResumableSessionContext,
  calls: FakeAiCalls,
  attempt = 1,
): Promise<void> {
  await openResumableGeminiSession(ctx);
  calls[0]!.callbacks.onclose?.();
  await flushBackoff(attempt);
}

/**
 * Build a fake client whose first connect succeeds and whose resume rejects.
 * @param onResumeAttempt - Hook run just before the resume rejects
 * @returns The fake client and an accessor for the first session's callbacks
 */
function makeFailingResumeAi(onResumeAttempt: () => void = () => {}): {
  ai: GoogleGenAI;
  firstCallbacks: () => Record<string, (arg?: unknown) => void>;
} {
  const session = { close: vi.fn() } as unknown as Session;
  let captured!: Record<string, (arg?: unknown) => void>;
  let n = 0;
  const connect = vi.fn(
    async (p: { callbacks: Record<string, (arg?: unknown) => void> }) => {
      n++;

      if (n === 1) {
        captured = p.callbacks;

        return session;
      }

      onResumeAttempt();
      throw new Error("resume failed");
    },
  );

  return {
    ai: { live: { connect } } as unknown as GoogleGenAI,
    firstCallbacks: () => captured,
  };
}

/** A failed connect's callback: the SDK fires one of these before rejecting. */
type SetupFailureVia = "onclose" | "onerror";

/**
 * Build a fake client that fails like @google/genai 3: a connect that fails
 * before setup completes fires its onclose/onerror callback, then rejects.
 * @param via - Which callback a failing connect fires
 * @param failCalls - 1-based connect calls that fail
 * @param onFail - Hook run when a connect fails, before its callback
 * @returns The fake client, its connect spy, the shared session, and each call's callbacks
 */
function makeSetupFailureAi(
  via: SetupFailureVia,
  failCalls: number[],
  onFail: () => void = () => {},
) {
  const session = { close: vi.fn() } as unknown as Session;
  const callbacks: Record<string, (arg?: unknown) => void>[] = [];
  const connect = vi.fn(
    async (p: { callbacks: Record<string, (arg?: unknown) => void> }) => {
      callbacks.push(p.callbacks);

      if (!failCalls.includes(callbacks.length)) {
        return session;
      }

      onFail();
      p.callbacks[via]?.(via === "onerror" ? new Error("ws error") : undefined);
      throw new Error("Live connection closed before setup completed");
    },
  );

  return {
    ai: { live: { connect } } as unknown as GoogleGenAI,
    connect,
    session,
    callbacks,
  };
}

/**
 * Drive past every resume backoff up to MAX_RESUME_ATTEMPTS.
 */
async function flushAllBackoffs(): Promise<void> {
  for (let attempt = 1; attempt <= MAX_RESUME_ATTEMPTS + 1; attempt++) {
    await flushBackoff(attempt);
  }
}

describe("openResumableGeminiSession", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("opens a session enabling resumption and returns it", async () => {
    const { ai, session, calls } = makeFakeAi();

    const result = await openResumableGeminiSession(makeCtx(ai));

    expect(result).toBe(session);
    expect(calls[0]!.config.sessionResumption).toStrictEqual({});
  });

  it("resumes with the stored handle after an unexpected close", async () => {
    const { ai, calls } = makeFakeAi();
    const ctx = ctxWithHandle(ai, {}, "h-7");

    await openThenResume(ctx, calls);

    expect(ai.live.connect).toHaveBeenCalledTimes(2);
    expect(calls[1]!.config.sessionResumption).toStrictEqual({ handle: "h-7" });
    expect(ctx.onSession).toHaveBeenCalledTimes(1);
    expect(ctx.onDrop).not.toHaveBeenCalled();
  });

  it("reports an unrecoverable drop when no handle is available", async () => {
    const { ai, calls } = makeFakeAi();
    const ctx = makeCtx(ai);

    await openThenClose(ctx, calls);

    expect(ai.live.connect).toHaveBeenCalledTimes(1);
    expect(ctx.onDrop).toHaveBeenCalledWith(
      "Connection lost. Press Talk to reconnect.",
    );
  });

  it("reports the transport error message when erroring without a handle", async () => {
    const { ai, calls } = makeFakeAi();
    const ctx = makeCtx(ai);

    await openResumableGeminiSession(ctx);
    calls[0]!.callbacks.onerror?.(new Error("ws down"));
    await vi.advanceTimersByTimeAsync(0);

    expect(ctx.onDrop).toHaveBeenCalledWith("ws down");
  });

  it("uses a fallback message when the transport error has no text", async () => {
    const { ai, calls } = makeFakeAi();
    const ctx = makeCtx(ai);

    await openResumableGeminiSession(ctx);
    // An empty error string extracts to "", so the `||` fallback supplies text.
    calls[0]!.callbacks.onerror?.("");
    await vi.advanceTimersByTimeAsync(0);

    expect(ctx.onDrop).toHaveBeenCalledWith("Voice connection error.");
  });

  it("handles a drop once when onerror and onclose both fire", async () => {
    const { ai, calls } = makeFakeAi();
    const ctx = ctxWithHandle(ai);

    await openResumableGeminiSession(ctx);
    calls[0]!.callbacks.onerror?.(new Error("x"));
    calls[0]!.callbacks.onclose?.();
    await flushBackoff(1);

    expect(ai.live.connect).toHaveBeenCalledTimes(2);
    expect(ctx.onSession).toHaveBeenCalledTimes(1);
  });

  it("does not resume after an intentional close", async () => {
    const { ai, calls } = makeFakeAi();
    const ctx = ctxWithHandle(ai, { isIntentionalClose: () => true });

    await openThenClose(ctx, calls);

    expect(ai.live.connect).toHaveBeenCalledTimes(1);
    expect(ctx.onDrop).not.toHaveBeenCalled();
  });

  it("closes a resumed session that races teardown instead of installing it", async () => {
    // close throws to also exercise closeQuietly's swallow path.
    const { ai, session, calls } = makeFakeAi(() => {
      throw new Error("already closed");
    });
    let staleChecks = 0;
    const ctx = ctxWithHandle(ai, {
      // false at handleClose and after the backoff, true after the resume.
      isStale: () => staleChecks++ >= 2,
    });

    await openThenResume(ctx, calls);

    expect(ctx.onSession).not.toHaveBeenCalled();
    expect(session.close).toHaveBeenCalled();
  });

  it("retries a rejected resume, then reports one drop after MAX_RESUME_ATTEMPTS", async () => {
    const { ai, firstCallbacks } = makeFailingResumeAi();
    const ctx = ctxWithHandle(ai);

    await openResumableGeminiSession(ctx);
    firstCallbacks().onclose?.();
    await flushAllBackoffs();

    expect(ai.live.connect).toHaveBeenCalledTimes(1 + MAX_RESUME_ATTEMPTS);
    expect(ctx.onDrop).toHaveBeenCalledTimes(1);
    expect(ctx.onDrop).toHaveBeenCalledWith(
      `Voice connection lost after ${MAX_RESUME_ATTEMPTS} resume attempts. Press Talk to reconnect. (resume failed)`,
    );
  });

  it("waits attempt * RESUME_BACKOFF_MS before retrying", async () => {
    const { ai, calls } = makeFakeAi();
    const ctx = ctxWithHandle(ai);

    await openResumableGeminiSession(ctx);
    calls[0]!.callbacks.onclose?.();

    // Not yet enough time for attempt 1's wait.
    await vi.advanceTimersByTimeAsync(RESUME_BACKOFF_MS - 1);
    expect(ai.live.connect).toHaveBeenCalledTimes(1);

    // Cross attempt 1's threshold → second connect.
    await vi.advanceTimersByTimeAsync(1);
    expect(ai.live.connect).toHaveBeenCalledTimes(2);
  });

  it("resets the attempt counter on the first message after setup, not on setup", async () => {
    const { ai, calls } = makeFakeAi();
    const ctx = ctxWithHandle(ai);

    await openThenResume(ctx, calls);

    // The resumed session's setupComplete already reached onmessage, before
    // connect() resolved. That alone proves nothing.
    expect(ctx.resumeRef.current.attempts).toBe(1);

    calls[1]!.callbacks.onmessage?.(msg({}));

    expect(ctx.resumeRef.current.attempts).toBe(0);
  });

  it("trips the cap for a server that accepts setup and then drops, every time", async () => {
    const { ai, calls } = makeFakeAi();
    const ctx = ctxWithHandle(ai);

    await openResumableGeminiSession(ctx);

    for (let n = 1; n <= MAX_RESUME_ATTEMPTS; n++) {
      calls[n - 1]!.callbacks.onclose?.();
      await flushBackoff(n);
    }

    expect(ai.live.connect).toHaveBeenCalledTimes(1 + MAX_RESUME_ATTEMPTS);
    expect(ctx.onDrop).not.toHaveBeenCalled();

    calls[MAX_RESUME_ATTEMPTS]!.callbacks.onclose?.();
    await vi.advanceTimersByTimeAsync(0);

    expect(ai.live.connect).toHaveBeenCalledTimes(1 + MAX_RESUME_ATTEMPTS);
    expect(ctx.onDrop).toHaveBeenCalledTimes(1);
  });

  it("stops resuming and reports a drop after MAX_RESUME_ATTEMPTS failures", async () => {
    // Pre-seed counter at MAX so the next resume attempt hits the cap.
    const { ai, calls } = makeFakeAi();
    const ctx = makeCtx(ai, {
      resumeRef: { current: { handle: "h", attempts: MAX_RESUME_ATTEMPTS } },
    });

    await openThenClose(ctx, calls);

    expect(ai.live.connect).toHaveBeenCalledTimes(1);
    expect(ctx.onDrop).toHaveBeenCalledWith(
      `Voice connection lost after ${MAX_RESUME_ATTEMPTS} resume attempts. Press Talk to reconnect.`,
    );
  });

  it("ignores repeat onmessage calls after the first reset", async () => {
    // The receivedMessage gate is per-session; only the first message resets.
    // A later message shouldn't re-reset (counter already 0, but exercise the
    // branch where `receivedMessage` is true).
    const { ai, calls } = makeFakeAi();
    const ctx = ctxWithHandle(ai);

    await openThenResume(ctx, calls);

    calls[1]!.callbacks.onmessage?.(msg({}));
    expect(ctx.resumeRef.current.attempts).toBe(0);

    // Manually bump and re-fire onmessage; the gate should NOT reset it again.
    ctx.resumeRef.current.attempts = 5;
    calls[1]!.callbacks.onmessage?.(msg({}));
    expect(ctx.resumeRef.current.attempts).toBe(5);
  });

  it("ignores a delayed close on a session we've already replaced", async () => {
    // Cover the dropHandled guard on the second close: handleClose returns
    // early so resumeOrFail isn't called again for this session.
    const { ai, calls } = makeFakeAi();
    const ctx = ctxWithHandle(ai);

    await openThenResume(ctx, calls);
    calls[0]!.callbacks.onclose?.();
    await flushBackoff(2);

    // Only the original close triggered a resume.
    expect(ai.live.connect).toHaveBeenCalledTimes(2);
  });

  it("per-session sentinel blocks a stale onclose from kicking off a second resume", async () => {
    // Open session 1, then open session 2 directly (this bumps sessionGenRef).
    // Now session 1's onclose fires fresh — its closure-local dropHandled is
    // still false, so without the sentinel handleClose would proceed and call
    // resumeOrFail, opening a third session on top of the live second one.
    const { ai, calls } = makeFakeAi();
    const ctx = ctxWithHandle(ai);

    await openResumableGeminiSession(ctx);
    await openResumableGeminiSession(ctx);

    expect(ai.live.connect).toHaveBeenCalledTimes(2);
    expect(ctx.sessionGenRef.current).toBe(2);

    calls[0]!.callbacks.onclose?.();
    await flushBackoff(1);
    await flushBackoff(2);

    expect(ai.live.connect).toHaveBeenCalledTimes(2);
  });

  it("does not call onDrop when a resume fails after intentional close", async () => {
    // The user clicks Stop during a failing resume. Without the catch-side
    // stale/intentional check, onDrop fires with "Connection lost" → status
    // ends at error instead of the expected idle.
    let intentional = false;
    const { ai, firstCallbacks } = makeFailingResumeAi(() => {
      // Simulate the user clicking Stop while live.connect was rejecting.
      intentional = true;
    });
    const ctx = ctxWithHandle(ai, { isIntentionalClose: () => intentional });

    await openResumableGeminiSession(ctx);
    firstCallbacks().onclose?.();
    await flushBackoff(1);

    expect(ctx.onDrop).not.toHaveBeenCalled();
  });
});

describe("openResumableGeminiSession with failures before setup completes", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each<SetupFailureVia>(["onclose", "onerror"])(
    "a first connect that fails via %s rejects without resuming",
    async (via) => {
      const { ai, connect } = makeSetupFailureAi(via, [1]);
      const ctx = ctxWithHandle(ai);

      await expect(openResumableGeminiSession(ctx)).rejects.toThrow(
        "before setup completed",
      );
      await flushAllBackoffs();

      expect(connect).toHaveBeenCalledTimes(1);
      expect(ctx.onDrop).not.toHaveBeenCalled();
    },
  );

  it.each<SetupFailureVia>(["onclose", "onerror"])(
    "a resume that fails via %s counts as one attempt and retries",
    async (via) => {
      const { ai, connect, callbacks } = makeSetupFailureAi(via, [2]);
      const ctx = ctxWithHandle(ai);

      await openResumableGeminiSession(ctx);
      callbacks[0]!.onclose?.();
      await flushBackoff(1);

      expect(connect).toHaveBeenCalledTimes(2);
      expect(ctx.onDrop).not.toHaveBeenCalled();
      // Attempt 1 failed and counted; attempt 2 is waiting out its backoff.
      expect(ctx.resumeRef.current.attempts).toBe(2);

      await flushBackoff(2);

      expect(connect).toHaveBeenCalledTimes(3);
      expect(ctx.onSession).toHaveBeenCalledTimes(1);
      expect(ctx.onDrop).not.toHaveBeenCalled();
    },
  );

  it.each<SetupFailureVia>(["onclose", "onerror"])(
    "resumes that all fail via %s drop once after MAX_RESUME_ATTEMPTS",
    async (via) => {
      const { ai, connect, callbacks } = makeSetupFailureAi(via, [2, 3, 4, 5]);
      const ctx = ctxWithHandle(ai);

      await openResumableGeminiSession(ctx);
      callbacks[0]!.onclose?.();
      await flushAllBackoffs();

      expect(connect).toHaveBeenCalledTimes(1 + MAX_RESUME_ATTEMPTS);
      expect(ctx.onSession).not.toHaveBeenCalled();
      expect(ctx.onDrop).toHaveBeenCalledTimes(1);
      expect(ctx.onDrop).toHaveBeenCalledWith(
        `Voice connection lost after ${MAX_RESUME_ATTEMPTS} resume attempts. Press Talk to reconnect. (Live connection closed before setup completed)`,
      );
    },
  );

  it("ignores a failed attempt's late close after its rejection", async () => {
    const { ai, connect, callbacks } = makeSetupFailureAi("onerror", [2]);
    const ctx = ctxWithHandle(ai);

    await openResumableGeminiSession(ctx);
    callbacks[0]!.onclose?.();
    await flushBackoff(1);
    // The SDK closes the socket after rejecting, so onclose follows onerror.
    callbacks[1]!.onclose?.();
    await flushAllBackoffs();

    expect(connect).toHaveBeenCalledTimes(3);
    expect(ctx.onSession).toHaveBeenCalledTimes(1);
    expect(ctx.onDrop).not.toHaveBeenCalled();
  });

  it("rejects and closes a session that dropped while connect still resolved", async () => {
    const session = { close: vi.fn() } as unknown as Session;
    const connect = vi.fn(
      async (p: { callbacks: Record<string, (arg?: unknown) => void> }) => {
        p.callbacks.onclose?.();

        return session;
      },
    );
    const ctx = ctxWithHandle({ live: { connect } } as unknown as GoogleGenAI);

    await expect(openResumableGeminiSession(ctx)).rejects.toThrow(
      "Connection lost. Press Talk to reconnect.",
    );
    expect(session.close).toHaveBeenCalled();
    expect(ctx.onDrop).not.toHaveBeenCalled();
  });

  it("does not reconnect once the session goes stale during the backoff", async () => {
    let stale = false;
    const { ai, connect, callbacks } = makeSetupFailureAi("onclose", []);
    const ctx = ctxWithHandle(ai, { isStale: () => stale });

    await openResumableGeminiSession(ctx);
    callbacks[0]!.onclose?.();
    stale = true;
    await flushAllBackoffs();

    expect(connect).toHaveBeenCalledTimes(1);
    expect(ctx.onDrop).not.toHaveBeenCalled();
  });

  it("stops retrying when Stop lands during a failing resume", async () => {
    let intentional = false;
    const { ai, connect, callbacks } = makeSetupFailureAi(
      "onclose",
      [2, 3, 4],
      () => {
        intentional = true;
      },
    );
    const ctx = ctxWithHandle(ai, { isIntentionalClose: () => intentional });

    await openResumableGeminiSession(ctx);
    callbacks[0]!.onclose?.();
    await flushAllBackoffs();

    expect(connect).toHaveBeenCalledTimes(2);
    expect(ctx.onDrop).not.toHaveBeenCalled();
  });
});

describe("closeQuietly", () => {
  it("swallows a close that throws", () => {
    const session = {
      close: () => {
        throw new Error("boom");
      },
    } as unknown as Session;

    expect(() => closeQuietly(session)).not.toThrow();
  });
});
