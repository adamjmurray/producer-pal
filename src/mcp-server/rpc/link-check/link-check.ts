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

const waiting = new Set<() => void>();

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

/** Register the route the device answers a link check on. */
export function registerLinkCheckRoute(): void {
  registerNodeRoute(LINK_CHECK_ROUTE, () => {
    for (const answered of waiting) {
      answered();
    }

    waiting.clear();

    return {};
  });
}
