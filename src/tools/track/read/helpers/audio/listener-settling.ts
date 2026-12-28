// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { waitUntil } from "#src/shared/max/v8-wait-until.ts";
import { type MaybePromise } from "#src/tools/shared/write-pipeline/write-pipeline-types.ts";

// A listener stores the bar it was hearing up to 100 ms after the transport
// stops. Asked sooner, it answers with what it held before: an older pass of
// the bar, or no last bar. The rest is margin for a busy Live.
const SETTLE_MS = 300;

const POLL_MS = 20;

let stoppedAt: number | undefined;

/**
 * Note that Producer Pal stopped the transport. Call it at every
 * `stop_playing`, or a listener read right after it is out of date.
 */
export function noteTransportStop(): void {
  stoppedAt = Date.now();
}

/**
 * Run a track read, once the listeners have stored what they heard before
 * Producer Pal last stopped the transport.
 * @param include - The read's include list; only `audio` waits
 * @param read - Does the read
 * @returns What the read returns, as a promise only when it had to wait
 */
export function onceListenersSettled<T>(
  include: string[] | undefined,
  read: () => T,
): MaybePromise<T> {
  if (include?.includes("audio") !== true || settled()) {
    return read();
  }

  return waitUntil(settled, {
    pollingInterval: POLL_MS,
    maxRetries: SETTLE_MS / POLL_MS + 5,
  }).then(read);
}

/** Forget the last stop (tests). */
export function resetTransportStop(): void {
  stoppedAt = undefined;
}

function settled(): boolean {
  return stoppedAt == null || Date.now() - stoppedAt >= SETTLE_MS;
}
