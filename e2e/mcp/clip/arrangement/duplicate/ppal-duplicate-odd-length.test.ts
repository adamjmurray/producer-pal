// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * E2E tests for cutting up a recorded take, whose length isn't a whole number
 * of beats. Live rounds clip times, so a trim ending exactly at such a clip's
 * end can leave a zero-length clip behind, which no result mentions. Clips set
 * to an odd length through the tools don't show it, so these record real
 * takes.
 *
 * Uses: e2e-test-set (108 BPM, 4/4: a bar is 2.2 s), on tracks the tests add
 *
 * Run with: npm run e2e:mcp -- ppal-duplicate-odd-length
 */
import { type TestContext, describe, expect, it } from "vitest";
import { playbackCalls } from "../../../control/helpers/playback-test-helpers.ts";
import {
  createTestTrack,
  skipWithCountIn,
} from "../../../live-set/recording/armed-track-test-helpers.ts";
import {
  setConfig,
  setupMcpTestContext,
  sleep,
} from "../../../mcp-test-helpers.ts";
import { beats } from "../../helpers/arrangement-clip-query-test-helpers.ts";
import {
  duplicateClipAndSettle,
  readTrackClips,
  updateClip,
} from "../../helpers/clip-io-test-helpers.ts";

const ctx = setupMcpTestContext({ once: true });
const { playback } = playbackCalls(ctx);

/** A clip on a track's main lane. */
interface PlacedClip {
  id: string;
  arrangementLength: string;
}

/** The track recorded on, and its takes in order. */
interface Recorded {
  track: number;
  takes: PlacedClip[];
}

const TAKE_STARTS = [3, 6];
/** Long enough to cut more than a bar off: shorter cuts left nothing behind. */
const TAKE_BARS = 2;
const TAKES = TAKE_STARTS.map((_, take) => ({ take }));
const TEST = { timeout: 60_000 };

let recorded: Recorded | null = null;

describe("a recorded take", () => {
  it.for(TAKES)(
    "leaves only the copy when part of take $take is copied",
    TEST,
    async ({ take }, testCtx) => {
      await expectOnlyCopy(await takeAt(take, testCtx), {});
    },
  );

  it.for(TAKES)(
    "leaves only the copy when a range of take $take is copied",
    TEST,
    async ({ take }, testCtx) => {
      await expectOnlyCopy(await takeAt(take, testCtx), { sourceStart: "1|2" });
    },
  );

  // Last: it cuts the takes up.
  it.for(TAKES)(
    "leaves only the pieces when take $take is split in three",
    TEST,
    async ({ take }, testCtx) => {
      const { id, arrangementLength } = await takeAt(take, testCtx);
      const { track } = recorded!;
      const start = TAKE_STARTS[take]!;
      const others = (await clipsOn(track))
        .filter((clip) => clip.id !== id)
        .map((clip) => clip.id);

      await updateClip(ctx.client!, id, {
        arrangementSplit: `${start}|2,${start}|3`,
      });

      const pieces = (await clipsOn(track)).filter(
        (clip) => !others.includes(clip.id),
      );
      const lengths = pieces.map((piece) => beats(piece.arrangementLength));

      expect(lengths).toStrictEqual([
        1,
        1,
        expect.closeTo(beats(arrangementLength) - 2, 2),
      ]);
    },
  );
});

/**
 * A take, recording them all the first time one is asked for.
 * @param take - Which take
 * @param testCtx - The running test's context, to skip it with Count-In on
 * @returns The take
 */
async function takeAt(take: number, testCtx: TestContext): Promise<PlacedClip> {
  await setConfig({ liveApiEnabled: true });
  await sleep(50);
  await skipWithCountIn(ctx.client!, testCtx);
  recorded ??= await recordTakes();

  return recorded.takes[take]!;
}

/** @returns A new track with a take at each start */
async function recordTakes(): Promise<Recorded> {
  const created = await createTestTrack(ctx.client!, "audio");
  const track = Number(created.path!.slice(1));

  for (const start of TAKE_STARTS) {
    await playback({
      action: "play-arrangement",
      startTime: `${start}|1`,
      endTime: `${start + TAKE_BARS}|1`,
      record: true,
    });
    await sleep(500);
  }

  // Copies made from here on aren't recorded over.
  await ctx.client!.callTool({
    name: "ppal-update-track",
    arguments: { id: created.id, arm: false },
  });

  const takes = await clipsOn(track);

  expect(takes).toHaveLength(TAKE_STARTS.length);

  return { track, takes };
}

/**
 * Copy half a bar of a take to a new track, and check that is all it holds.
 * @param take - The take
 * @param args - More ppal-duplicate args
 */
async function expectOnlyCopy(
  take: PlacedClip,
  args: Record<string, unknown>,
): Promise<void> {
  const created = await createTestTrack(ctx.client!, "audio", {
    name: "Copy",
    arm: false,
  });
  const copy = await duplicateClipAndSettle(ctx.client!, take.id, {
    toPath: `${created.path}[5|1]`,
    arrangementLength: "n/2",
    ...args,
  });

  expect(await clipsOn(Number(created.path!.slice(1)))).toStrictEqual([
    { id: copy.id, arrangementLength: "n/2" },
  ]);
}

/**
 * @param track - The track's index
 * @returns Every clip on its main lane, in arrangement order
 */
async function clipsOn(track: number): Promise<PlacedClip[]> {
  const { arrangementClips } = await readTrackClips(ctx.client!, track);

  return (arrangementClips ?? []).map(({ id, arrangementLength }) => ({
    id,
    arrangementLength: arrangementLength!,
  }));
}
