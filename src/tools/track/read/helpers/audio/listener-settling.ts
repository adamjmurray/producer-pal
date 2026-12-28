// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { askListenerStatus } from "#src/live-api-adapter/protocols/plugin-host-v8-protocol.ts";
import { waitUntil } from "#src/shared/max/v8-wait-until.ts";
import { type MaybePromise } from "#src/tools/shared/write-pipeline/write-pipeline-types.ts";

const POLL_MS = 20;

// About a second. A listener usually takes 100 to 200 ms. Counted in polls, not
// by the clock: while Max is busy neither the listener nor this makes progress.
const MAX_POLLS = 50;

/**
 * Wait for every PPal Listener to hear that the transport stopped and save its
 * last bar. Await it before a call that stopped the transport answers: the
 * write queue then holds the next read, change and play until the listeners are
 * done. A Set with no listener doesn't wait.
 * @returns Whether they are all done, as a promise only when it had to wait
 */
export function awaitListeners(): MaybePromise<boolean> {
  return (
    listenersDone() ||
    waitUntil(listenersDone, {
      pollingInterval: POLL_MS,
      maxRetries: MAX_POLLS,
    })
  );
}

function listenersDone(): boolean {
  return askListenerStatus().every(
    ({ playing, filing }) => !playing && !filing,
  );
}
