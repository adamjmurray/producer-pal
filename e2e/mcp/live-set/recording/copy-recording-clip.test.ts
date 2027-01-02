// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * E2E tests for copying and moving a session clip that is still recording:
 * Live gives it a length of millions of bars until the take ends, so it is
 * skipped before anything changes.
 * Uses: e2e-test-set (108 BPM, 4/4: a bar is 2.2 s)
 * See: e2e/live-sets/specs/e2e-test-set-spec.md
 *
 * Run with: npm run e2e:mcp -- live-set/recording/copy-recording-clip
 */
import { describe, expect, it, type TestContext } from "vitest";
import { liveApi } from "../../clip/helpers/arrangement-lane-test-helpers.ts";
import {
  getToolErrorMessage,
  parseToolResult,
  setupMcpTestContext,
  sleep,
} from "../../mcp-test-helpers";
import { playbackCalls } from "../../control/helpers/playback-test-helpers.ts";
import {
  playbackTrackMaker,
  skipWithCountIn,
} from "./armed-track-test-helpers.ts";

const ctx = setupMcpTestContext();
const { callPlayback, playback } = playbackCalls(ctx);
const newTrack = playbackTrackMaker(ctx);

const TEST_MS = 40_000;
const STILL_RECORDING = "the clip is still recording; try again once it stops";

interface TrackClips {
  sessionClips?: Array<{ path: string; recording?: boolean }>;
  arrangementClips?: Array<{ path: string; arrangementLength: string }>;
  takeLanes?: unknown[];
}

interface SceneCopy {
  clips: Array<{ path: string; detail?: string }>;
  detail?: string;
}

async function call(
  name: string,
  args: Record<string, unknown>,
): Promise<unknown> {
  return await ctx.client!.callTool({ name, arguments: args });
}

/**
 * Start a take that runs until stopped, and wait until Live has its clip.
 * @param testCtx - The running test's context
 * @param type - The track's type
 * @param scene - The scene whose slot records
 * @returns The track's path
 */
async function startTake(
  testCtx: TestContext,
  type: "audio" | "midi",
  scene = 0,
): Promise<string> {
  await skipWithCountIn(ctx.client!, testCtx);
  const track = await newTrack(type);

  await playback({
    action: "play-session-clips",
    path: `${track}/s${scene}`,
    record: true,
  });
  await sleep(1500);

  return track;
}

async function readTrack(path: string): Promise<TrackClips> {
  return parseToolResult<TrackClips>(
    await call("ppal-read-track", {
      path,
      include: ["session-clips", "arrangement-clips", "timing"],
    }),
  );
}

async function songCount(
  count: "sceneCount" | "regularTrackCount",
): Promise<number> {
  return parseToolResult<Record<typeof count, number>>(
    await call("ppal-read-live-set", {}),
  )[count];
}

/**
 * Check the take is the track's only clip, still recording, with no lanes made.
 * @param track - The track's path
 */
async function expectOnlyTheTake(track: string): Promise<void> {
  const read = await readTrack(track);

  expect(read.sessionClips).toStrictEqual([
    expect.objectContaining({ path: `${track}/s0`, recording: true }),
  ]);
  expect(read.arrangementClips).toStrictEqual([]);
  expect(read.takeLanes).toBeUndefined();
}

describe("copying a clip that is still recording", () => {
  it.for(["audio", "midi"] as const)(
    "skips every copy and move of an %s take, and copies it once it stops",
    { timeout: TEST_MS },
    async (type, testCtx) => {
      const track = await startTake(testCtx, type);
      const take = `${track}/s0`;
      const scenes = await songCount("sceneCount");
      const destinations = [`${track}[70|1]`, `${track}/l0[60|1]`];

      const copies = parseToolResult<unknown[]>(
        await call("ppal-duplicate", {
          type: "clip",
          path: take,
          toPath: destinations.join(","),
        }),
      );

      expect(copies).toStrictEqual(
        destinations.map((path) => ({
          path,
          ok: false,
          detail: STILL_RECORDING,
        })),
      );

      const toSlot = await call("ppal-duplicate", {
        type: "clip",
        path: take,
        toPath: `${track}/s2`,
      });

      expect(getToolErrorMessage(toSlot)).toContain(STILL_RECORDING);

      // Past the last scene: a refused move must not make the scenes first.
      const move = await call("ppal-update-clip", {
        path: take,
        toPath: `${track}/s${scenes + 2}`,
      });

      expect(getToolErrorMessage(move)).toContain(
        `not moved: ${STILL_RECORDING}`,
      );
      expect(await songCount("sceneCount")).toBe(scenes);
      await expectOnlyTheTake(track);

      await callPlayback({ action: "stop" });
      await sleep(500);

      parseToolResult(
        await call("ppal-duplicate", {
          type: "clip",
          path: take,
          toPath: destinations[0],
        }),
      );

      const [copy] = (await readTrack(track)).arrangementClips!;

      // Bars, where the take read as millions of them while it recorded.
      expect(copy!.arrangementLength).toMatch(/^\dbar$/);
    },
  );

  it(
    "copies the rest of its scene to the arrangement, and says it was left out",
    { timeout: TEST_MS },
    async (testCtx) => {
      const other = await newTrack("midi", false);

      parseToolResult(
        await call("ppal-create-clip", {
          path: `${other}/s7`,
          notes: "C3 1|1",
          length: "2bar",
        }),
      );

      const track = await startTake(testCtx, "audio", 7);
      const copy = parseToolResult<SceneCopy>(
        await call("ppal-duplicate", {
          type: "scene",
          path: "s7",
          toPath: "[90|1]",
        }),
      );

      expect(copy.detail).toBe(
        `the clip at ${track}/s7 was not copied: it is still recording`,
      );
      expect(copy.clips).toContainEqual({
        id: expect.any(String),
        path: `${other}[90|1]`,
      });
      expect((await readTrack(track)).arrangementClips).toStrictEqual([]);
      expect((await readTrack(other)).arrangementClips).toStrictEqual([
        expect.objectContaining({ arrangementLength: "2bar" }),
      ]);
    },
  );

  it(
    "names the take when Live won't copy its scene or its track",
    { timeout: TEST_MS },
    async (testCtx) => {
      const track = await startTake(testCtx, "audio");
      const scenes = await songCount("sceneCount");
      const count = await songCount("regularTrackCount");

      for (const [type, path] of [
        ["scene", "s0"],
        ["track", track],
      ]) {
        expect(
          getToolErrorMessage(await call("ppal-duplicate", { type, path })),
        ).toContain(
          `Live can't copy ${path} while the clip at ${track}/s0 is still recording; try again once it stops`,
        );
      }

      expect(await songCount("sceneCount")).toBe(scenes);
      expect(await songCount("regularTrackCount")).toBe(count);
      await expectOnlyTheTake(track);
    },
  );

  // Live says is_recording for this clip too, but it has its real length.
  it(
    "copies a MIDI clip that is being overdubbed",
    { timeout: TEST_MS },
    async () => {
      const track = await newTrack("midi");
      const clip = `${track}/s0`;
      const record = async (value: number): Promise<unknown> =>
        await liveApi(ctx.client!, "live_set", [
          { type: "set-property", property: "session_record", value },
        ]);

      parseToolResult(
        await call("ppal-create-clip", {
          path: clip,
          notes: "C3 1|1",
          length: "1bar",
        }),
      );
      await playback({ action: "play-session-clips", path: clip });
      await sleep(500);

      try {
        await record(1);
        await sleep(2500);
        expect((await readTrack(track)).sessionClips).toStrictEqual([
          expect.objectContaining({ path: clip, recording: true }),
        ]);

        const toPath = [`${track}[70|1]`, `${track}/l0[60|1]`];

        expect(
          parseToolResult(
            await call("ppal-duplicate", {
              type: "clip",
              path: clip,
              toPath: toPath.join(","),
            }),
          ),
        ).toStrictEqual(
          toPath.map((path) =>
            expect.objectContaining({ id: expect.any(String), path }),
          ),
        );
        parseToolResult(
          await call("ppal-duplicate", {
            type: "clip",
            path: clip,
            toPath: `${track}/s2`,
          }),
        );
      } finally {
        await record(0);
      }
    },
  );
});
