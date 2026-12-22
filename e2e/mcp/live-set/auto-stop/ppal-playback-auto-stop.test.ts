// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * E2E tests for ppal-playback play-arrangement with endTime, and wait-for-stop:
 * the arrangement plays one section and stops by itself.
 * Uses: e2e-test-set (108 BPM, 4/4: a bar is 2.2 s)
 * See: e2e/live-sets/specs/e2e-test-set-spec.md
 *
 * A call holds for the stop as long as its deadline allows, about 20 s here.
 * The two long cases play past that, so the file takes about a minute.
 *
 * Run with: npm run e2e:mcp -- live-set/auto-stop/ppal-playback-auto-stop
 */
import { beforeEach, describe, expect, it } from "vitest";
import { liveApi } from "../../clip/helpers/arrangement-lane-test-helpers.ts";
import {
  getToolErrorMessage,
  isToolError,
  setConfig,
  setupMcpTestContext,
  sleep,
} from "../../mcp-test-helpers";
import {
  type PlaybackResult,
  playbackCalls,
} from "../../control/helpers/playback-test-helpers.ts";

const ctx = setupMcpTestContext();
const { callPlayback, playback, isPlaying } = playbackCalls(ctx);

type StopResult = PlaybackResult & { autoStop?: string };

/** Bar 15 is 56 beats in: 31 s at 108 BPM, more than one call holds. */
const LONG = { action: "play-arrangement", startTime: "1|1", endTime: "15|1" };
const LONG_TEST_MS = 90_000;

/**
 * @returns The playhead, in beats
 */
async function readPlayhead(): Promise<number> {
  const read = await liveApi(ctx.client!, "live_set", [
    { type: "get-property", property: "current_song_time" },
  ]);

  return read.results[0] as number;
}

describe("ppal-playback stop at endTime", () => {
  beforeEach(async () => {
    // The config resets before each test, which hides ppal-live-api.
    await setConfig({ liveApiEnabled: true });
    await sleep(50);
  });

  it("plays a section and stops at its end", async () => {
    const startedAt = Date.now();

    const result: StopResult = await playback({
      action: "play-arrangement",
      startTime: "1|1",
      endTime: "3|1",
    });

    // Two bars at 108 BPM
    expect(Date.now() - startedAt).toBeGreaterThan(4000);
    expect(result.playing).toBe(false);
    expect(result.autoStop).toBe("stopped at 3|1");

    await sleep(250);
    expect(await isPlaying()).toBeFalsy();

    // At beat 8, and no more than a poll or two past it
    const playhead = await readPlayhead();

    expect(playhead).toBeGreaterThanOrEqual(8);
    expect(playhead).toBeLessThan(8.5);

    // The stop left the start position where the call put it.
    expect((await playback({ action: "play-arrangement" })).startTime).toBe(
      "1|1",
    );
    await playback({ action: "stop" });
  });

  it(
    "answers while a long section still plays, and wait-for-stop sees it out",
    async () => {
      const first: StopResult = await playback(LONG);

      expect(first.playing).toBe(true);
      expect(first.autoStop).toMatch(
        /^playing, about \d+s left; wait-for-stop holds until it stops$/,
      );

      const waited: StopResult = await playback({ action: "wait-for-stop" });

      expect(waited.playing).toBe(false);
      expect(waited.autoStop).toBe("stopped at 15|1");

      await sleep(250);
      expect(await isPlaying()).toBeFalsy();
      expect(await readPlayhead()).toBeLessThan(56.5);
    },
    LONG_TEST_MS,
  );

  it(
    "says where the user stopped the transport before the end",
    async () => {
      const first: StopResult = await playback(LONG);

      expect(first.playing).toBe(true);

      await liveApi(ctx.client!, "live_set", [
        { type: "call", method: "stop_playing" },
      ]);

      const waited: StopResult = await playback({ action: "wait-for-stop" });

      expect(waited.playing).toBe(false);
      expect(waited.autoStop).toMatch(/^stopped early at \d+\|\d$/);

      // A stop clears it.
      await playback({ action: "stop" });

      const after: StopResult = await playback({ action: "wait-for-stop" });

      expect(after.autoStop).toBe("no stop armed");
    },
    LONG_TEST_MS,
  );

  it("refuses an endTime the loop would wrap before, and plays nothing", async () => {
    const result = await callPlayback({
      action: "play-arrangement",
      startTime: "1|1",
      endTime: "9|1",
      loopStart: "1|1",
      loopEnd: "5|1",
    });

    expect(isToolError(result)).toBe(true);
    expect(getToolErrorMessage(result)).toContain(
      "endTime 9|1 is not before the loop end 5|1",
    );
    expect(await isPlaying()).toBeFalsy();
  });

  it("refuses an endTime that isn't after the start position", async () => {
    const result = await callPlayback({
      action: "play-arrangement",
      startTime: "5|1",
      endTime: "3|1",
    });

    expect(isToolError(result)).toBe(true);
    expect(getToolErrorMessage(result)).toContain(
      "endTime 3|1 is not after the start position 5|1",
    );
    expect(await isPlaying()).toBeFalsy();
  });
});
