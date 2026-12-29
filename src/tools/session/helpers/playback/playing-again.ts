// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * How long Live may keep answering with the old play state. Seen up to 75 ms
 * after a start; assumed no longer after a stop.
 */
const SETTLE_MS = 200;

/**
 * Watch for Live playing again after a stop, as when the user presses play.
 * Right after stop_playing Live can still read as playing, so that counts only
 * once it has read as stopped, or once the lag is over.
 * @param liveSet - The live_set object
 * @param stoppedAt - When the stop was sent, as Date.now() answers
 * @returns Asks whether Live plays again now
 */
export function playingAgain(
  liveSet: LiveAPI,
  stoppedAt: number,
): () => boolean {
  let settled = false;

  return () => {
    const playing = (liveSet.getProperty("is_playing") as number) > 0;

    settled ||= !playing || Date.now() - stoppedAt >= SETTLE_MS;

    return playing && settled;
  };
}
