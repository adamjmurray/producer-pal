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

// Whether a check went unanswered and nothing has answered since.
let down = false;

/**
 * Ask the device to answer, and wait for it. Safe to run concurrently: one
 * answer settles every check in flight.
 *
 * @param timeoutMs - How long to wait for the answer
 * @returns Whether the device answered in time
 */
export function linkCheck(timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    const answered = (): void => {
      clearTimeout(timer);
      resolve(true);
    };

    const timer = setTimeout(() => {
      waiting.delete(answered);
      resolve(false);
    }, timeoutMs);

    waiting.add(answered);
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

  down = !answered;

  return answered;
}

/**
 * Check the link after a tool call timed out. The device may only be busy, so
 * the timed-out call keeps its own answer; this decides what later calls get.
 */
export function recheckLinkAfterTimeout(): void {
  void linkCheck(LINK_RECHECK_MS).then((answered) => {
    if (!answered) {
      down = true;
    }
  });
}

/**
 * @returns Whether the device failed its last check, at startup or after a
 *   timed-out call, and hasn't answered one since
 */
export function isLinkDown(): boolean {
  return down;
}

/** Register the route the device answers a link check on. */
export function registerLinkCheckRoute(): void {
  registerNodeRoute(LINK_CHECK_ROUTE, () => {
    down = false;

    for (const answered of waiting) {
      answered();
    }

    waiting.clear();

    return {};
  });
}
