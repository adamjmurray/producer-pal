// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import {
  LINK_CHECK_ACK_TIMEOUT_MS,
  LINK_CHECK_ROUTE,
} from "#src/shared/max/contracts/link-check-contract.ts";
import { maxError } from "#src/shared/max/v8-max-console.ts";
import { detachWarningCapture } from "#src/shared/max/v8-warning-capture.ts";
import { requestNode } from "./node-request-v8-protocol.ts";

/**
 * Answer the server's link check, and say so in the Max console when the
 * answer doesn't get through: the server can't tell that case from a device
 * that never heard it.
 */
export function answerLinkCheck(): void {
  // Detached: a void-ed async call outlives any request that might be running.
  detachWarningCapture(async () => {
    const response = await requestNode(
      LINK_CHECK_ROUTE,
      {},
      LINK_CHECK_ACK_TIMEOUT_MS,
    );

    if (!response.success) {
      maxError(
        `Producer Pal link check failed: the device heard the server, but its answer didn't get through (${response.error}).`,
      );
    }
  });
}
