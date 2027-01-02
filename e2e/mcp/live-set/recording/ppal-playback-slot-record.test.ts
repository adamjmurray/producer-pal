// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * E2E tests for ppal-playback play-session-clips with record: an empty slot on
 * an armed track records, for slotRecordLength or until stopped.
 * Uses: e2e-test-set (108 BPM, 4/4: a bar is 2.2 s)
 * See: e2e/live-sets/specs/e2e-test-set-spec.md
 *
 * Run with: npm run e2e:mcp -- live-set/recording/ppal-playback-slot-record
 */
import { describe, expect, it } from "vitest";
import { liveApi } from "../../clip/helpers/arrangement-lane-test-helpers.ts";
import {
  getToolErrorMessage,
  isToolError,
  parseToolResult,
  setupMcpTestContext,
  sleep,
} from "../../mcp-test-helpers";
import {
  expectOneWav,
  readSampleAudio,
} from "../../clip/read/sample-audio-test-helpers.ts";
import { playbackCalls } from "../../control/helpers/playback-test-helpers.ts";
import {
  createTestTrack,
  skipWithCountIn,
  usePlaybackTestTracks,
} from "./armed-track-test-helpers.ts";

const ctx = setupMcpTestContext();
const { callPlayback, playback, clipPlaying } = playbackCalls(ctx);

const TEST_MS = 30_000;
const PLAY = "play-session-clips";
const UNARMED = "empty slot not recorded: its track isn't armed";

const tracks = usePlaybackTestTracks(ctx);

/**
 * Make a track for this test, deleted after it.
 * @param type - The track's type
 * @param arm - Whether to arm it
 * @returns The track's path
 */
async function track(type: "audio" | "midi", arm = true): Promise<string> {
  const created = await createTestTrack(ctx.client!, type, { arm });

  tracks.push(created);

  return created.path!;
}

/**
 * A session clip, as read-clip has it, with its length in beats.
 * @param path - The clip's slot, e.g. "t12/s0"
 * @param include - "sample" for an audio clip's file, "notes" for a MIDI one's
 * @returns The clip
 */
async function readSlotClip(
  path: string,
  include: "sample" | "notes",
): Promise<{
  id: string;
  type: string;
  beats: number;
  sampleFile?: string;
  notes?: string;
}> {
  const clip = parseToolResult<{
    id: string;
    type: string;
    sampleFile?: string;
    notes?: string;
  }>(
    await ctx.client!.callTool({
      name: "ppal-read-clip",
      arguments: { path, include: [include] },
    }),
  );
  const read = await liveApi(ctx.client!, `id ${clip.id}`, [
    { type: "get-property", property: "length" },
  ]);

  return { ...clip, beats: read.results[0] as number };
}

/**
 * @param path - A clip slot, e.g. "t12/s0"
 * @returns Whether it holds a clip
 */
async function slotHasClip(path: string): Promise<boolean> {
  return !isToolError(
    await ctx.client!.callTool({ name: "ppal-read-clip", arguments: { path } }),
  );
}

describe("ppal-playback play-session-clips with record", () => {
  it(
    "records two armed audio tracks for their own lengths",
    async (testCtx) => {
      await skipWithCountIn(ctx.client!, testCtx);
      const a = await track("audio");
      const b = await track("audio");

      const result = await playback({
        action: PLAY,
        path: `${a}/s0,${b}/s0`,
        record: true,
        slotRecordLength: "1bar,2bar",
      });

      expect(result.clip).toStrictEqual([
        { path: `${a}/s0`, detail: "recording 1bar, then plays it" },
        { path: `${b}/s0`, detail: "recording 2bar, then plays it" },
      ]);

      await sleep(6000);

      const first = await readSlotClip(`${a}/s0`, "sample");
      const second = await readSlotClip(`${b}/s0`, "sample");

      expect(first.beats).toBeCloseTo(4, 3);
      expect(second.beats).toBeCloseTo(8, 3);
      expect(first.sampleFile).toMatch(/\.(wav|aif|aiff)$/i);
      expect(second.sampleFile).toMatch(/\.(wav|aif|aiff)$/i);
    },
    TEST_MS,
  );

  it(
    "sends a take's audio only once it has stopped recording",
    async (testCtx) => {
      await skipWithCountIn(ctx.client!, testCtx);
      const slot = `${await track("audio")}/s0`;

      await playback({ action: PLAY, path: slot, record: true });
      await sleep(1500);

      const during = await readSampleAudio(slot);

      expect(parseToolResult(during)).toStrictEqual(
        expect.objectContaining({
          recording: true,
          sampleAudio: "not attached: the clip is still recording",
        }),
      );
      expect(during.content.some(({ type }) => type === "audio")).toBe(false);

      await callPlayback({ action: "stop" });
      await sleep(500);

      expectOneWav(await readSampleAudio(slot));
    },
    TEST_MS,
  );

  it(
    "records a one-bar MIDI clip on an armed MIDI track",
    async (testCtx) => {
      await skipWithCountIn(ctx.client!, testCtx);
      const midi = await track("midi");

      const result = await playback({
        action: PLAY,
        path: `${midi}/s0`,
        record: true,
        slotRecordLength: "1bar",
      });

      expect(result.clip).toStrictEqual({
        path: `${midi}/s0`,
        detail: "recording 1bar, then plays it",
      });

      await sleep(3500);

      const clip = await readSlotClip(`${midi}/s0`, "notes");

      expect(clip.type).toBe("midi");
      expect(clip.beats).toBeCloseTo(4, 3);
    },
    TEST_MS,
  );

  it(
    "plays a slot that has a clip, leaving the clip as it was",
    async (testCtx) => {
      await skipWithCountIn(ctx.client!, testCtx);
      const midi = await track("midi");
      const slot = `${midi}/s0`;

      parseToolResult(
        await ctx.client!.callTool({
          name: "ppal-create-clip",
          arguments: { path: slot, notes: "C3 1|1", length: "1bar" },
        }),
      );

      const before = await readSlotClip(slot, "notes");
      const result = await playback({
        action: PLAY,
        path: slot,
        record: true,
        slotRecordLength: "2bar",
      });

      // A lone length was meant for empty slots, so nothing is said of it.
      expect(result.clip).toStrictEqual({ id: before.id, path: slot });

      await sleep(3000);
      expect(await clipPlaying(slot)).toBe(true);

      const after = await readSlotClip(slot, "notes");

      expect(after.id).toBe(before.id);
      expect(after.beats).toBeCloseTo(4, 3);
      expect(after.notes).toBe(before.notes);
    },
    TEST_MS,
  );

  it(
    "leaves an empty slot on an unarmed track alone, and its track playing",
    async (testCtx) => {
      await skipWithCountIn(ctx.client!, testCtx);
      const midi = await track("midi", false);
      const playing = `${midi}/s0`;

      parseToolResult(
        await ctx.client!.callTool({
          name: "ppal-create-clip",
          arguments: { path: playing, notes: "C3 1|1", length: "1bar" },
        }),
      );
      await playback({ action: PLAY, path: playing });
      await sleep(1000);
      expect(await clipPlaying(playing)).toBe(true);

      const result = await callPlayback({
        action: PLAY,
        path: `${midi}/s1`,
        record: true,
      });

      expect(isToolError(result)).toBe(true);
      expect(getToolErrorMessage(result)).toContain(UNARMED);

      // Past the next bar line, where a wrongly fired slot's stop would land.
      await sleep(3000);
      expect(await clipPlaying(playing)).toBe(true);
      expect(await slotHasClip(`${midi}/s1`)).toBe(false);
    },
    TEST_MS,
  );

  it(
    "records until stopped with no length",
    async (testCtx) => {
      await skipWithCountIn(ctx.client!, testCtx);
      const audio = await track("audio");

      const result = await playback({
        action: PLAY,
        path: `${audio}/s0`,
        record: true,
      });

      expect(result.clip).toStrictEqual({
        path: `${audio}/s0`,
        detail: "recording until stopped",
      });

      await sleep(3000);
      await playback({ action: "stop" });
      await sleep(500);

      const clip = await readSlotClip(`${audio}/s0`, "sample");

      expect(clip.beats).toBeGreaterThan(0);
      expect(clip.sampleFile).toMatch(/\.(wav|aif|aiff)$/i);
    },
    TEST_MS,
  );

  it(
    "leaves a take an earlier call started running when another call records",
    async (testCtx) => {
      await skipWithCountIn(ctx.client!, testCtx);
      const first = await track("audio");
      const second = await track("audio");
      const third = await track("audio");

      await playback({
        action: PLAY,
        path: `${first}/s0`,
        record: true,
        slotRecordLength: "4bar",
      });
      await sleep(3000);

      // Over the playing transport, no restart: its stop would end the 4bar take.
      await playback({
        action: PLAY,
        path: `${second}/s0,${third}/s0`,
        record: true,
        slotRecordLength: "1bar",
      });
      await sleep(8000);

      expect((await readSlotClip(`${first}/s0`, "sample")).beats).toBeCloseTo(
        16,
        3,
      );
      expect((await readSlotClip(`${second}/s0`, "sample")).beats).toBeCloseTo(
        4,
        3,
      );
      expect((await readSlotClip(`${third}/s0`, "sample")).beats).toBeCloseTo(
        4,
        3,
      );
    },
    TEST_MS,
  );

  it("refuses a length without record, and lengths that don't match", async () => {
    const audio = await track("audio");

    const withoutRecord = await callPlayback({
      action: PLAY,
      path: `${audio}/s0`,
      slotRecordLength: "1bar",
    });

    expect(getToolErrorMessage(withoutRecord)).toContain(
      "slotRecordLength is only for record: true",
    );

    const mismatch = await callPlayback({
      action: PLAY,
      path: `${audio}/s0,${audio}/s1`,
      record: true,
      slotRecordLength: "1bar,2bar,4bar",
    });

    expect(getToolErrorMessage(mismatch)).toContain(
      "path names 2 slots but slotRecordLength names 3 lengths",
    );

    // Without record an empty slot still has nothing to play.
    const plain = await callPlayback({ action: PLAY, path: `${audio}/s0` });

    expect(getToolErrorMessage(plain)).toContain("no clip to play");
    expect(await slotHasClip(`${audio}/s0`)).toBe(false);
  });
});
