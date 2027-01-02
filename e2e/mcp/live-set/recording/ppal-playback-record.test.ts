// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * E2E tests for ppal-playback play-arrangement with record: the armed tracks
 * record into the arrangement over the range the call names.
 * Uses: e2e-test-set (108 BPM, 4/4: a bar is 2.2 s)
 * See: e2e/live-sets/specs/e2e-test-set-spec.md
 *
 * Run with: npm run e2e:mcp -- live-set/recording/ppal-playback-record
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
  createTestTrack,
  skipWithCountIn,
} from "./armed-track-test-helpers.ts";
import {
  type PlaybackResult,
  playbackCalls,
} from "../../control/helpers/playback-test-helpers.ts";

const ctx = setupMcpTestContext();
const { callPlayback, playback, isPlaying, readClip, clipPlaying } =
  playbackCalls(ctx);

type RecordResult = PlaybackResult & {
  record?: boolean;
  armed?: Array<{ id: string; path?: string }>;
  stoppedSessionClips?: Array<{ id?: string; path?: string }>;
  autoStop?: string;
};

/** A take, as the Live API has it */
interface Take {
  id: string;
  startBeats: number;
  endBeats: number;
  sampleFile?: string;
}

const TEST_MS = 30_000;

let track: CreateTrackResult | null = null;

async function call(
  name: string,
  args: Record<string, unknown>,
): Promise<unknown> {
  return await ctx.client!.callTool({ name, arguments: args });
}

/**
 * Create an audio track and arm it.
 * @returns The track
 */
async function createArmedAudioTrack(): Promise<CreateTrackResult> {
  return await createTestTrack(ctx.client!, "audio");
}

/**
 * Every arrangement clip on a track, with where it sits and its audio file.
 * @param trackPath - The track, e.g. "t12"
 * @returns The takes, in arrangement order
 */
async function readTakes(trackPath: string): Promise<Take[]> {
  const read = parseToolResult<{ arrangementClips?: Array<{ id: string }> }>(
    await call("ppal-read-track", {
      path: trackPath,
      include: ["arrangement-clips"],
    }),
  );

  return await Promise.all(
    (read.arrangementClips ?? []).map(async ({ id }) => {
      const times = await liveApi(ctx.client!, `id ${id}`, [
        { type: "get-property", property: "start_time" },
        { type: "get-property", property: "end_time" },
      ]);
      const clip = parseToolResult<{ sampleFile?: string }>(
        await call("ppal-read-clip", { id, include: ["sample"] }),
      );

      return {
        id,
        startBeats: times.results[0] as number,
        endBeats: times.results[1] as number,
        sampleFile: clip.sampleFile,
      };
    }),
  );
}

/** @returns Live's arrangement record switch */
async function readRecordMode(): Promise<number> {
  return await readSongNumber("record_mode");
}

/**
 * @param property - A numeric live_set property
 * @returns Its value
 */
async function readSongNumber(property: string): Promise<number> {
  const read = await liveApi(ctx.client!, "live_set", [
    { type: "get-property", property },
  ]);

  return read.results[0] as number;
}

/**
 * Check recording is off and the track holds one take, starting at bar 3.
 * @param trackPath - The track, e.g. "t12"
 * @returns The take
 */
async function expectOneTakeAtBar3(trackPath: string): Promise<Take> {
  // Live turns recording off when the transport stops.
  expect(await readRecordMode()).toBe(0);

  const takes = await readTakes(trackPath);

  expect(takes).toHaveLength(1);
  expect(takes[0]!.startBeats).toBeCloseTo(8, 2);

  return takes[0]!;
}

describe("ppal-playback play-arrangement with record", () => {
  beforeEach(async () => {
    // The config resets before each test, which hides ppal-live-api.
    await setConfig({ liveApiEnabled: true });
    await sleep(50);
  });

  afterEach(async () => {
    // A test that failed midway may have left a take running.
    await callPlayback({ action: "stop" });

    if (track != null) {
      await call("ppal-delete", { id: track.id, type: "track" });
      track = null;
    }
  });

  it(
    "records one bar from a stopped transport and stops at endTime",
    async (testCtx) => {
      await skipWithCountIn(ctx.client!, testCtx);
      track = await createArmedAudioTrack();

      const result: RecordResult = await playback({
        action: "play-arrangement",
        startTime: "3|1",
        endTime: "4|1",
        record: true,
      });

      expect(result.record).toBe(true);
      expect(result.armed).toContainEqual({ id: track.id, path: track.path });
      expect(result.autoStop).toBe("stopped at 4|1");
      expect(result.playing).toBe(false);
      expect(result).not.toHaveProperty("stoppedSessionClips");

      await sleep(500);
      expect(await isPlaying()).toBeFalsy();
      const take = await expectOneTakeAtBar3(track.path!);

      // The stop lands 20 to 80 ms late, so the take runs a little long.
      expect(take.endBeats - take.startBeats).toBeGreaterThan(3.9);
      expect(take.endBeats - take.startBeats).toBeLessThan(4.3);
      expect(take.sampleFile).toMatch(/\.(wav|aif|aiff)$/i);
    },
    TEST_MS,
  );

  it(
    "restarts a playing transport at startTime and records one take there",
    async (testCtx) => {
      await skipWithCountIn(ctx.client!, testCtx);
      track = await createArmedAudioTrack();

      await playback({ action: "play-arrangement", startTime: "1|1" });
      await sleep(1000);
      expect(await isPlaying()).toBe(true);

      const result: RecordResult = await playback({
        action: "play-arrangement",
        startTime: "3|1",
        endTime: "4|1",
        record: true,
      });

      expect(result.autoStop).toBe("stopped at 4|1");

      await sleep(500);
      await expectOneTakeAtBar3(track.path!);
    },
    TEST_MS,
  );

  // Live ignores a start position past song_length, so this would record over
  // the first take, where the start position was.
  it.for([
    ["stopped", "audio"],
    ["playing", "midi"],
  ] as const)(
    "records past the end of the song from a %s transport, on an armed %s track",
    { timeout: TEST_MS },
    async ([transport, type], testCtx) => {
      await skipWithCountIn(ctx.client!, testCtx);
      track = await createTestTrack(ctx.client!, type);

      await playback({
        action: "play-arrangement",
        startTime: "3|1",
        endTime: "3|3",
        record: true,
      });
      await sleep(500);
      const firstTake = await expectOneTakeAtBar3(track.path!);

      const songLength = await readSongNumber("song_length");
      const barsBefore = Math.ceil(songLength / 4) + 2;

      if (transport === "playing") {
        await playback({ action: "play-arrangement" });
        await sleep(300);
      }

      expect((await isPlaying()) ?? false).toBe(transport === "playing");

      const result: RecordResult = await playback({
        action: "play-arrangement",
        startTime: `${barsBefore + 1}|1`,
        endTime: `${barsBefore + 1}|3`,
        record: true,
      });

      expect(result.record).toBe(true);
      expect(result).not.toHaveProperty("startTime");
      expect(result.autoStop).toBe(`stopped at ${barsBefore + 1}|3`);

      await sleep(500);
      const takes = await readTakes(track.path!);

      // Only the two takes: the temp clip that got Live there is gone.
      expect(takes).toHaveLength(2);
      expect(takes[0]).toStrictEqual(firstTake);
      expect(takes[1]!.startBeats).toBeCloseTo(barsBefore * 4, 2);
      expect(takes[1]!.endBeats - takes[1]!.startBeats).toBeGreaterThan(1.9);
    },
  );

  it(
    "stops a playing session clip, and names it",
    async (testCtx) => {
      await skipWithCountIn(ctx.client!, testCtx);
      track = await createArmedAudioTrack();

      const launched = await playback({
        action: "play-session-clips",
        path: "t0/s0",
      });
      const { id } = launched.clip as { id: string };

      await sleep(1000);
      expect((await readClip("t0/s0")).playing).toBe(true);

      const before = await readTakes("t0");

      expect(before).not.toHaveLength(0);

      const result: RecordResult = await playback({
        action: "play-arrangement",
        startTime: "3|1",
        endTime: "4|1",
        record: true,
      });

      // The Set can open with other clips set to play.
      expect(result.stoppedSessionClips).toContainEqual({ id, path: "t0/s0" });
      expect(result.autoStop).toBe("stopped at 4|1");

      await sleep(500);
      await expectOneTakeAtBar3(track.path!);
      // Left playing, the clip would have been written over t0's own bar 3.
      expect(await readTakes("t0")).toStrictEqual(before);
    },
    TEST_MS,
  );

  it(
    "ends the running take on a plain play, and records nothing there",
    async (testCtx) => {
      await skipWithCountIn(ctx.client!, testCtx);
      track = await createArmedAudioTrack();

      await playback({
        action: "play-arrangement",
        startTime: "3|1",
        record: true,
      });
      await sleep(2000);
      expect(await readRecordMode()).toBe(1);

      const result: RecordResult = await playback({
        action: "play-arrangement",
        startTime: "1|1",
      });

      expect(result.playing).toBe(true);
      expect(result.record).toBe(false);

      // Long enough for a stray take at 1|1 to show.
      await sleep(1500);
      expect(await isPlaying()).toBe(true);
      expect(await readRecordMode()).toBe(0);

      await playback({ action: "stop" });
      await sleep(500);
      const take = await expectOneTakeAtBar3(track.path!);

      // 2 s at 108 BPM is 3.6 beats; calls in between run it longer.
      expect(take.endBeats - take.startBeats).toBeGreaterThan(2.5);
    },
    TEST_MS,
  );

  it(
    "keeps the take running when several session clips are launched",
    async (testCtx) => {
      await skipWithCountIn(ctx.client!, testCtx);
      track = await createArmedAudioTrack();

      await playback({
        action: "play-arrangement",
        startTime: "3|1",
        record: true,
      });
      await sleep(3000);

      const before = await readSongNumber("current_song_time");
      const result = await playback({
        action: "play-session-clips",
        path: "t0/s0,t1/s0",
      });

      expect(result.playing).toBe(true);
      expect(result.clip).toHaveLength(2);

      // A restart would put the playhead back at bar 3, behind `before`.
      await sleep(1000);
      const after = await readSongNumber("current_song_time");

      expect(after).toBeGreaterThan(before);
      expect(await readRecordMode()).toBe(1);

      // Past the next bar, where launch quantization starts the clips.
      await sleep(2000);
      expect(await clipPlaying("t0/s0")).toBe(true);
      expect(await clipPlaying("t1/s0")).toBe(true);

      await playback({ action: "stop" });
      await sleep(500);
      const take = await expectOneTakeAtBar3(track.path!);

      expect(take.endBeats).toBeGreaterThan(after);
    },
    TEST_MS,
  );

  it("refuses record on another action, and records nothing", async () => {
    const result = await callPlayback({ action: "stop", record: true });

    expect(isToolError(result)).toBe(true);
    expect(getToolErrorMessage(result)).toContain(
      'record is only for action "play-arrangement" or "play-session-clips"; this call has action "stop"',
    );
  });
});
