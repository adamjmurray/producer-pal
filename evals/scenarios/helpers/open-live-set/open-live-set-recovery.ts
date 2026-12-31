// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Retrying a Live Set open when Live stops answering.
 *
 * Live occasionally wedges — it stops serving MCP, refuses to swap Sets, and
 * then comes back on its own several minutes later. Without a retry every
 * scenario in that window is scored, and a wall of clean zeros looks exactly
 * like a real regression. Waiting is enough surprisingly often; killing Live is
 * the fallback, and its next launch is a cold one.
 */

import { styleText } from "node:util";
import { openLiveSet } from "../../open-live-set.ts";
import { LiveStuckError } from "./open-live-set-dialogs.ts";
import { killLive } from "./live-app/kill-live.ts";
import { errorMessage } from "#src/shared/error-message.ts";
import { sleep } from "#evals/shared/sleep.ts";

/** How many times to try the open in total, including the first attempt. */
const MAX_ATTEMPTS = 3;

/** How long to leave a wedged Live alone before trying again. */
const RETRY_WAIT_MS = 60_000;

/** How long to wait after killing Live before asking for a cold launch. */
const RELAUNCH_WAIT_MS = 20_000;

/**
 * Open a Live Set, retrying when Live is wedged. The first retry just waits —
 * Live often recovers by itself. The second kills Live first, so the open that
 * follows is a cold launch.
 *
 * @param projectPath - Path to the .als file
 */
export async function openLiveSetWithRecovery(
  projectPath: string,
): Promise<void> {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      await openLiveSet(projectPath);

      return;
    } catch (error) {
      // Killing Live would only bring the same unreachable dialog back.
      if (error instanceof LiveStuckError || attempt === MAX_ATTEMPTS) {
        throw error;
      }

      const message = errorMessage(error);

      console.warn(
        styleText(
          "yellow",
          `\nLive Set open failed (attempt ${attempt}/${MAX_ATTEMPTS}): ${message}`,
        ),
      );

      await recoverBeforeRetry(attempt);
    }
  }
}

/**
 * Wait out a wedged Live, and on the second failure kill it so the next open
 * cold-launches.
 *
 * @param attempt - Which attempt just failed (1-based)
 */
async function recoverBeforeRetry(attempt: number): Promise<void> {
  if (attempt === 1) {
    console.warn(
      styleText("gray", `Waiting ${RETRY_WAIT_MS / 1000}s for Live to settle…`),
    );
    await sleep(RETRY_WAIT_MS);

    return;
  }

  console.warn(styleText("gray", "Killing Live and cold-launching…"));
  await killLive();
  await sleep(RELAUNCH_WAIT_MS);
}
