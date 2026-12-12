// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Whether messages flow between this server and the device's V8 code. When
// they don't, the HTTP server still looks healthy and every tool call times
// out, so this is the one check that tells those apart.

import Max from "max-api";
import { LINK_CHECK_ROUTE } from "#src/shared/max/contracts/link-check-contract.ts";
import { registerNodeRoute } from "../node-request-protocol.ts";

/** What to tell a person or model when the device doesn't answer. */
export const LINK_DOWN_ADVICE =
  "This happens when Live's audio is off: in Live's Settings → Audio, set " +
  'Driver Type to anything but "No Audio".';

/** How long a tool call waits on a link that looked down. */
export const LINK_RECHECK_MS = 3000;

const waiting = new Set<() => void>();

/** Which check the device missed: the one at startup, or one after a timeout. */
export type LinkDownCause = "startup" | "timeout";

// Why the link is down: the last unanswered check, until something answers.
let down: LinkDownCause | null = null;

/**
 * Ask the device to answer, and wait for it. Safe to run concurrently: one
 * answer settles every check in flight.
 *
 * @param timeoutMs - How long to wait for the answer
 * @param signal - Ends the wait early, with no answer
 * @returns Whether the device answered in time
 */
export function linkCheck(
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<boolean> {
  if (signal?.aborted === true) {
    return Promise.resolve(false);
  }

  return new Promise((resolve) => {
    const settle = (answer: boolean): void => {
      clearTimeout(timer);
      waiting.delete(answered);
      signal?.removeEventListener("abort", noAnswer);
      resolve(answer);
    };

    const answered = (): void => settle(true);
    const noAnswer = (): void => settle(false);
    const timer = setTimeout(noAnswer, timeoutMs);

    waiting.add(answered);
    signal?.addEventListener("abort", noAnswer);
    // Rides the "config" outlet, the one Node → V8 message the patch passes on
    // by name. The 1 is a dummy value.
    void Max.outlet("config", "linkCheck", 1);
  });
}

/**
 * Run the check the server makes when it starts, and remember a failure so
 * tool calls can say so instead of timing out.
 *
 * @param timeoutMs - How long to wait for the answer
 * @returns Whether the device answered in time
 */
export async function startupLinkCheck(timeoutMs: number): Promise<boolean> {
  const answered = await linkCheck(timeoutMs);

  down = answered ? null : "startup";

  return answered;
}

/**
 * Check the link after a tool call timed out. The device may only be busy, so
 * the timed-out call keeps its own answer; this decides what later calls get.
 */
export function recheckLinkAfterTimeout(): void {
  void linkCheck(LINK_RECHECK_MS).then((answered) => {
    // A startup failure stays the reason: the audio advice fits it best.
    if (!answered) {
      down ??= "timeout";
    }
  });
}

/**
 * @returns Whether the device failed its last check, at startup or after a
 *   timed-out call, and hasn't answered one since
 */
export function isLinkDown(): boolean {
  return down != null;
}

/**
 * @returns Which check failed, or null when the link isn't down. A timeout
 *   usually means Live is busy; a startup failure usually means audio is off.
 */
export function linkDownCause(): LinkDownCause | null {
  return down;
}

/** Register the route the device answers a link check on. */
export function registerLinkCheckRoute(): void {
  registerNodeRoute(LINK_CHECK_ROUTE, () => {
    down = null;

    for (const answered of waiting) {
      answered();
    }

    waiting.clear();

    return {};
  });
}
