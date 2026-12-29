// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * E2E tests for ppal-playback stop while another call holds for its own stop: it
 * doesn't wait for the hold, and the held call answers too.
 * Uses: e2e-test-set (108 BPM, 4/4: a bar is 2.2 s)
 * See: e2e/live-sets/specs/e2e-test-set-spec.md
 *
 * Run with: npm run e2e:mcp -- live-set/auto-stop/ppal-playback-stop-during-hold
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { connectMcp } from "#evals/chat/mcp.ts";
import { MCP_URL } from "#evals/shared/mcp-url.ts";
import { liveApi } from "../../clip/helpers/arrangement-lane-test-helpers.ts";
import {
  type McpTestContext,
  setConfig,
  setupMcpTestContext,
  sleep,
} from "../../mcp-test-helpers";
import {
  type PlaybackResult,
  playbackCalls,
} from "../../control/helpers/playback-test-helpers.ts";

type StopResult = PlaybackResult & { autoStop?: string };

const ctx = setupMcpTestContext();
const { isPlaying } = playbackCalls(ctx);

/** 17.8 s, which one call can hold for */
const PLAY = {
  action: "play-arrangement",
  startTime: "1|1",
  loop: false,
  endAfter: "8bar",
};
const STOP = { action: "stop" };
const CANCELLED = "cancelled by another playback call";
/** Far more than a stop takes, and far less than what is left of the play */
const AT_ONCE_MS = 4000;
const TEST_MS = 60_000;

/**
 * Run a playback call, timing it.
 * @param from - Whose client sends it
 * @param args - The call's args
 * @returns What it answered, and how long it took in ms
 */
async function timed(
  from: McpTestContext,
  args: Record<string, unknown>,
): Promise<{ result: StopResult; ms: number }> {
  const startedAt = Date.now();
  const result: StopResult = await playbackCalls(from).playback(args);

  return { result, ms: Date.now() - startedAt };
}

/**
 * Expect the transport to have played, and to have stopped early in the play.
 */
async function expectStoppedEarly(): Promise<void> {
  await sleep(250);
  expect(await isPlaying()).toBeFalsy();

  const read = await liveApi(ctx.client!, "live_set", [
    { type: "get-property", property: "current_song_time" },
  ]);

  // Of 32 beats.
  expect(read.results[0]).toBeLessThan(8);
}

describe("ppal-playback stop during a hold", () => {
  const other: McpTestContext = { connection: null, client: null };

  beforeEach(async () => {
    // The config resets before each test, which hides ppal-live-api.
    await setConfig({ liveApiEnabled: true });
    await sleep(50);

    const connection = await connectMcp(MCP_URL);

    other.connection = connection;
    other.client = connection.client;
  });

  afterEach(async () => {
    await playbackCalls(ctx).callPlayback(STOP);
    await other.client?.close();
  });

  it(
    "stops another client's play at once",
    async () => {
      const playing = timed(ctx, PLAY);

      await sleep(1500);

      const stop = await timed(other, STOP);
      const play = await playing;

      expect(stop.ms).toBeLessThan(AT_ONCE_MS);
      expect(stop.result.playing).toBe(false);
      expect(play.ms).toBeGreaterThan(1400);
      expect(play.ms).toBeLessThan(1500 + AT_ONCE_MS);
      expect(play.result.playing).toBe(false);
      expect(play.result.autoStop).toBe(CANCELLED);
      await expectStoppedEarly();
    },
    TEST_MS,
  );

  it(
    "cuts a play sent along with it, from the same client",
    async () => {
      const [play, stop] = await Promise.all([
        timed(ctx, PLAY),
        timed(ctx, STOP),
      ]);

      expect(stop.ms).toBeLessThan(AT_ONCE_MS);
      expect(play.ms).toBeLessThan(AT_ONCE_MS);
      expect(play.result.playing).toBe(false);
      expect(play.result.autoStop).toBe(CANCELLED);
      await expectStoppedEarly();
    },
    TEST_MS,
  );
});
