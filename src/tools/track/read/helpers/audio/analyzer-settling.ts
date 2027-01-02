// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { askAnalyzerStatus } from "#src/live-api-adapter/protocols/plugin-host-v8-protocol.ts";
import { waitUntil } from "#src/shared/max/v8-wait-until.ts";
import { type MaybePromise } from "#src/tools/shared/write-pipeline/write-pipeline-types.ts";

const POLL_MS = 20;

// About a second. An analyzer usually takes under 100 ms. Counted in polls, not
// by the clock: while Max is busy neither the analyzer nor this makes progress.
const MAX_POLLS = 50;

/**
 * Wait for every PPal Analyzer to notice that the transport stopped and save its
 * last bar. Await it before a call that stopped the transport answers: the
 * write queue then holds the next read, change and play until the analyzers are
 * done. A Set with no analyzer doesn't wait.
 * @param playingAgain - Whether Live plays again: the analyzers are then busy
 *   with that play, so the wait ends
 * @returns Whether nothing is left to wait for, as a promise only when it had
 *   to wait
 */
export function awaitAnalyzers(
  playingAgain?: () => boolean,
): MaybePromise<boolean> {
  const over = (): boolean => analyzersDone() || playingAgain?.() === true;

  return (
    over() ||
    waitUntil(over, { pollingInterval: POLL_MS, maxRetries: MAX_POLLS })
  );
}

function analyzersDone(): boolean {
  return askAnalyzerStatus().every(
    ({ playing, filing }) => !playing && !filing,
  );
}
