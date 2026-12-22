// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import {
  type FunctionDeclaration,
  type GoogleGenAI,
  type Session,
} from "@google/genai";
import { type GeminiVadSettings } from "#webui/hooks/settings/helpers/turn-detection-settings";
import { buildGeminiConfig } from "#webui/hooks/voice/gemini/gemini-client";
import {
  type GeminiMessageDeps,
  handleGeminiMessage,
} from "#webui/hooks/voice/gemini/gemini-message-handler";
import { extractErrorMessage } from "#webui/hooks/voice/helpers/response-failure";
import {
  MAX_RESUME_ATTEMPTS,
  RESUME_BACKOFF_MS,
} from "#webui/lib/constants/voice-resume";

/** Per-connection resumption state: server-issued handle + failed attempts.
 * `attempts` resets on the first message after setup (real traffic proves the
 * session is alive; `setupComplete` alone doesn't, since a server can accept
 * setup and then drop); the cap stops a dead server from driving an infinite
 * reconnect loop. */
export interface ResumeState {
  handle: string | null;
  attempts: number;
}

/** Connection state + lifecycle callbacks openResumableGeminiSession needs. */
export interface ResumableSessionContext {
  /** The GenAI client (carries the credential and API version). */
  ai: GoogleGenAI;
  /** Gemini Live model id. */
  model: string;
  /** Prebuilt voice name, or undefined for the default. */
  voice: string | undefined;
  /** VAD/turn-detection settings, or undefined for Live API defaults. */
  vad: GeminiVadSettings | undefined;
  /** Locked voice language (ISO-639-1 code), or undefined for English. */
  language: string | undefined;
  /** MCP tools exposed to the model. */
  functionDeclarations: FunctionDeclaration[];
  /** Message-handler deps (history builder, player, tool loop, UI setters). */
  deps: GeminiMessageDeps;
  /** Server-issued resumption handle + failed attempts counter. */
  resumeRef: { current: ResumeState };
  /** Per-session generation counter. openResumableGeminiSession bumps this and
   * captures the value; a late callback from a session whose id is no longer
   * current is ignored, so a delayed onclose from an already-replaced session
   * can't drive a second resume on top of the live one. */
  sessionGenRef: { current: number };
  /** True once teardown bumped the connect generation. */
  isStale: () => boolean;
  /** True when we initiated the close (disconnect/cleanup). */
  isIntentionalClose: () => boolean;
  /** Install a freshly (re)connected session as the active one. */
  onSession: (session: Session) => void;
  /** Report an unrecoverable drop (no handle, or a failed resume). */
  onDrop: (message: string) => void;
}

/**
 * Sleep, injectable for tests.
 * @param ms - milliseconds to wait
 * @returns A promise that resolves after the delay
 */
function resumeSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Open a Gemini Live session that transparently resumes after a server-initiated
 * drop. The Live API caps connection duration (~10–15 min) and periodically
 * issues resumption handles (captured by handleGeminiMessage); when the socket
 * closes or errors and a handle is available, this reconnects with it and swaps
 * the new session in without tearing down the mic, player, MCP client, or
 * transcript. A per-session `dropHandled` flag collapses the onerror+onclose pair
 * a dead socket fires (and ignores a late callback from a session we've already
 * replaced) so one drop triggers exactly one resume.
 *
 * Resolves only with a session that finished setup; any failure before that
 * rejects, and its callbacks never start a resume.
 *
 * @param ctx - Connection state and lifecycle callbacks
 * @returns The connected Live session
 */
export async function openResumableGeminiSession(
  ctx: ResumableSessionContext,
): Promise<Session> {
  let dropHandled = false;
  let receivedMessage = false;
  // Before connect() resolves, a close/error is only recorded. The SDK fires
  // the callback AND rejects connect() for a failure before setup completes;
  // the rejection alone reports it, or both would act on one failure.
  let established = false;
  // Cast keeps TS from narrowing to null: only the callbacks assign it.
  let earlyDrop = null as string | null;
  // Bump and capture: a late callback from this closure whose id no longer
  // matches the current generation belongs to a session that's already been
  // replaced — ignore it so it can't kick off a second concurrent resume.
  const mySessionId = ++ctx.sessionGenRef.current;

  const handleClose = (fallback: string): void => {
    if (!established) {
      earlyDrop ??= fallback;

      return;
    }

    if (ctx.sessionGenRef.current !== mySessionId) {
      return;
    }

    if (dropHandled || ctx.isIntentionalClose() || ctx.isStale()) {
      return;
    }

    dropHandled = true;
    void resumeOrFail(ctx, fallback);
  };

  const session = await ctx.ai.live.connect({
    model: ctx.model,
    callbacks: {
      onopen: () => {},
      onmessage: (m) => {
        // The first message after setup proves the session is genuinely alive.
        // Reset the consecutive-failures counter so a long conversation that
        // legitimately resumes every ~10 min keeps going, while a session that
        // drops before any traffic accumulates toward MAX_RESUME_ATTEMPTS. The
        // SDK delivers setupComplete before connect() resolves (`established`
        // still false), so it never counts.
        if (established && !receivedMessage) {
          receivedMessage = true;
          ctx.resumeRef.current.attempts = 0;
        }

        void handleGeminiMessage(m, ctx.deps);
      },
      onerror: (e) =>
        handleClose(extractErrorMessage(e) || "Voice connection error."),
      onclose: () => handleClose("Connection lost. Press Talk to reconnect."),
    },
    config: buildGeminiConfig({
      voice: ctx.voice,
      functionDeclarations: ctx.functionDeclarations,
      vad: ctx.vad,
      language: ctx.language,
      resumeHandle: ctx.resumeRef.current.handle ?? undefined,
    }),
  });

  // Dropped during connect but connect() still resolved: fail it the same way
  // as a rejection rather than hand back a dead session.
  if (earlyDrop != null) {
    closeQuietly(session);
    throw new Error(earlyDrop);
  }

  established = true;

  return session;
}

/**
 * Resume the session from the stored handle, or report an unrecoverable drop.
 * Without a handle (none issued yet) there is nothing to resume, so the drop is
 * surfaced with the original message. Each failed reconnect counts as one
 * attempt; attempt N waits N * RESUME_BACKOFF_MS, and after MAX_RESUME_ATTEMPTS
 * the drop is reported once. The counter resets when a resumed session gets its
 * first message after setup, so a long session that drops every ~10 min keeps
 * going.
 * Stops quietly once the session is stale or intentionally closed, and closes
 * a session that resumed after teardown instead of leaking it.
 *
 * @param ctx - Connection state and lifecycle callbacks
 * @param fallbackMessage - Drop message used when no handle is available
 */
async function resumeOrFail(
  ctx: ResumableSessionContext,
  fallbackMessage: string,
): Promise<void> {
  if (!ctx.resumeRef.current.handle) {
    ctx.onDrop(fallbackMessage);

    return;
  }

  const ended = (): boolean => ctx.isStale() || ctx.isIntentionalClose();
  // The last rejection's text, so the final drop keeps the server's reason.
  let lastError = "";

  for (;;) {
    const attempt = ctx.resumeRef.current.attempts + 1;

    if (attempt > MAX_RESUME_ATTEMPTS) {
      const reason = lastError ? ` (${lastError})` : "";

      ctx.onDrop(
        `Voice connection lost after ${MAX_RESUME_ATTEMPTS} resume attempts. Press Talk to reconnect.${reason}`,
      );

      return;
    }

    ctx.resumeRef.current.attempts = attempt;

    await resumeSleep(attempt * RESUME_BACKOFF_MS);

    if (ended()) {
      return;
    }

    try {
      const session = await openResumableGeminiSession(ctx);

      if (ended()) {
        closeQuietly(session);
      } else {
        ctx.onSession(session);
      }

      return;
    } catch (err) {
      // A Stop during a failing connect must leave the UI idle, not in error.
      if (ended()) {
        return;
      }

      lastError = extractErrorMessage(err);
    }
  }
}

/**
 * Close a session, swallowing any error (best-effort teardown).
 * @param session - The session to close
 */
export function closeQuietly(session: Session): void {
  try {
    session.close();
  } catch {
    // best-effort
  }
}
