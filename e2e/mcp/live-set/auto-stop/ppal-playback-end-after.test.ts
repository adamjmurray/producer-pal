// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * E2E tests for ppal-playback endAfter: the arrangement, a scene or Session
 * clips play for a set time, loop wraps included, and the transport stops.
 * Uses: e2e-test-set (108 BPM, 4/4: a bar is 2.2 s)
 * See: e2e/live-sets/specs/e2e-test-set-spec.md
 *
 * Run with: npm run e2e:mcp -- live-set/auto-stop/ppal-playback-end-after
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { liveApi } from "../../clip/helpers/arrangement-lane-test-helpers.ts";
import {
  type CreateTrackResult,
  getToolErrorMessage,
  isToolError,
  parseToolResult,
  setConfig,
  setupMcpTestContext,
  sleep,
} from "../../mcp-test-helpers";
import {
  type PlaybackResult,
  playbackCalls,
} from "../../control/helpers/playback-test-helpers.ts";
import {
  createTestTrack,
  deleteTestTracks,
  skipWithCountIn,
} from "../recording/armed-track-test-helpers.ts";

const ctx = setupMcpTestContext();
const { callPlayback, playback, isPlaying } = playbackCalls(ctx);

type StopResult = PlaybackResult & { autoStop?: string };

const BAR_MS = 2222;
const TEST_MS = 30_000;

const tracks: CreateTrackResult[] = [];

/**
 * Run a playback call that stops by itself, timing it.
 * @param args - The call's args
 * @returns What it answered, and how long it took in ms
 */
async function timedPlayback(
  args: Record<string, unknown>,
): Promise<{ result: StopResult; ms: number }> {
  const startedAt = Date.now();
  const result: StopResult = await playback(args);

  return { result, ms: Date.now() - startedAt };
}

/**
 * @returns Whether the transport is stopped, read once Live has caught up
 */
async function stoppedAfterwards(): Promise<boolean> {
  await sleep(250);

  return !(await isPlaying());
}

describe("ppal-playback endAfter", () => {
  beforeEach(async () => {
    // The config resets before each test, which hides ppal-live-api.
    await setConfig({ liveApiEnabled: true });
    await sleep(50);
  });

  afterEach(async () => {
    await callPlayback({ action: "stop" });
    await deleteTestTracks(ctx.client!, tracks);
  });

  it(
    "plays the arrangement for one bar from a stopped transport",
    async () => {
      const { result, ms } = await timedPlayback({
        action: "play-arrangement",
        startTime: "1|1",
        endAfter: "1bar",
      });

      expect(result.playing).toBe(false);
      expect(result.autoStop).toBe("stopped after 1bar");
      expect(ms).toBeGreaterThan(BAR_MS - 200);
      expect(ms).toBeLessThan(BAR_MS + 1500);
      expect(await stoppedAfterwards()).toBe(true);
    },
    TEST_MS,
  );

  it(
    "counts each pass of a one-bar loop",
    async () => {
      const before = await liveApi(ctx.client!, "live_set", [
        { type: "get-property", property: "loop" },
        { type: "get-property", property: "loop_start" },
        { type: "get-property", property: "loop_length" },
      ]);

      try {
        const { result, ms } = await timedPlayback({
          action: "play-arrangement",
          startTime: "1|1",
          loop: true,
          loopStart: "1|1",
          loopEnd: "2|1",
          endAfter: "3bar",
        });

        // Three passes: wrapping back to the loop start didn't cancel it.
        expect(result.autoStop).toBe("stopped after 3bar");
        expect(ms).toBeGreaterThan(6000);
        expect(ms).toBeLessThan(8500);
        expect(await stoppedAfterwards()).toBe(true);
      } finally {
        const [loop, loopStart, loopLength] = before.results;

        await liveApi(ctx.client!, "live_set", [
          { type: "set-property", property: "loop_start", value: loopStart },
          { type: "set-property", property: "loop_length", value: loopLength },
          { type: "set-property", property: "loop", value: loop },
        ]);
      }
    },
    TEST_MS,
  );

  it(
    "plays a Session clip for two bars",
    async () => {
      const { result, ms } = await timedPlayback({
        action: "play-session-clips",
        path: "t0/s0",
        endAfter: "2bar",
      });

      expect(result.playing).toBe(false);
      expect(result.autoStop).toBe("stopped after 2bar");
      expect(ms).toBeGreaterThan(2 * BAR_MS - 200);
      expect(await stoppedAfterwards()).toBe(true);
    },
    TEST_MS,
  );

  it(
    "counts from the launch, not the fire, over a playing transport",
    async (testCtx) => {
      const quantization = await liveApi(ctx.client!, "live_set", [
        { type: "get-property", property: "clip_trigger_quantization" },
      ]);

      // 4 is 1 Bar, which the timings below assume.
      testCtx.skip(
        quantization.results[0] !== 4,
        "the Set's global launch quantization isn't 1 Bar",
      );

      await playback({ action: "play-arrangement", startTime: "1|1" });
      await sleep(600);

      // Fired near beat 1.1, it launches at beat 4: a bar from there is 3.6 s.
      const { result, ms } = await timedPlayback({
        action: "play-session-clips",
        path: "t0/s0",
        endAfter: "1bar",
      });

      expect(result.autoStop).toBe("stopped after 1bar");
      expect(ms).toBeGreaterThan(3000);
      expect(ms).toBeLessThan(5500);
      expect(await stoppedAfterwards()).toBe(true);
    },
    TEST_MS,
  );

  it(
    "plays a scene for one bar",
    async () => {
      const { result, ms } = await timedPlayback({
        action: "play-scene",
        path: "s0",
        endAfter: "1bar",
      });

      expect(result.scene).toBeDefined();
      expect(result.autoStop).toBe("stopped after 1bar");
      expect(ms).toBeGreaterThan(BAR_MS - 200);
      expect(await stoppedAfterwards()).toBe(true);
    },
    TEST_MS,
  );

  it(
    "cuts a Session recording short, keeping the take",
    async (testCtx) => {
      await skipWithCountIn(ctx.client!, testCtx);
      const audio = await createTestTrack(ctx.client!, "audio");

      tracks.push(audio);
      const slot = `${audio.path!}/s0`;

      const result: StopResult = await playback({
        action: "play-session-clips",
        path: slot,
        record: true,
        slotRecordLength: "4bar",
        endAfter: "1bar",
      });

      expect(result.clip).toStrictEqual({
        path: slot,
        detail: "recording 4bar, cut short by endAfter 1bar",
      });
      expect(result.autoStop).toBe("stopped after 1bar");
      expect(await stoppedAfterwards()).toBe(true);

      const clip = parseToolResult<{ sampleFile?: string }>(
        await ctx.client!.callTool({
          name: "ppal-read-clip",
          arguments: { path: slot, include: ["sample"] },
        }),
      );

      expect(clip.sampleFile).toMatch(/\.(wav|aif|aiff)$/i);
    },
    TEST_MS,
  );

  it("refuses endAfter with endTime, and plays nothing", async () => {
    const result = await callPlayback({
      action: "play-arrangement",
      endTime: "5|1",
      endAfter: "1bar",
    });

    expect(isToolError(result)).toBe(true);
    expect(getToolErrorMessage(result)).toContain(
      "endTime and endAfter both stop playback",
    );
    expect(await isPlaying()).toBeFalsy();
  });

  it("refuses endAfter on stop", async () => {
    const result = await callPlayback({ action: "stop", endAfter: "1bar" });

    expect(isToolError(result)).toBe(true);
    expect(getToolErrorMessage(result)).toContain("endAfter is only for");
  });
});
