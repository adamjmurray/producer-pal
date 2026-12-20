// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * E2E test for the length a looping clip keeps when a move re-creates it, and
 * when arrangementLength asks for the length it already has.
 *
 * A move onto or off a take lane rebuilds the clip. A clip whose loop is shorter
 * than the stretch of arrangement it covers (a 3-bar loop shown for 4 bars) must
 * keep the 4 bars, not shrink to the loop.
 *
 * The last suite covers what `start`/`length` do to an unlooped arrangement
 * clip's span: Live makes the clip span its region, up to the next clip, so the
 * entry has to say how long the clip ended up.
 *
 * Uses: e2e-test-set (t8 = empty MIDI track, t7 = MIDI track with no clips,
 * t4[17|1] = looping audio clip)
 *
 * Run with: npm run e2e:mcp -- ppal-update-clip-lane-span
 */
import { describe, expect, it } from "vitest";
import {
  createMidiTrack,
  parseToolResult,
  type ReadClipResult,
  setConfig,
  setupMcpTestContext,
  sleep,
} from "../../mcp-test-helpers.ts";
import {
  createArrangementClip,
  readClipFully,
  updateClip,
} from "../helpers/clip-io-test-helpers.ts";
import { readArrangementClips } from "../helpers/arrangement-clip-query-test-helpers.ts";
import { CHILD_TRACK, EMPTY_MIDI_TRACK } from "../../e2e-test-set.ts";

const ctx = setupMcpTestContext({ once: true });

describe("a looping clip re-created on or off a take lane", () => {
  it("keeps its arrangement length, loop and markers both ways", async () => {
    await setConfig({ liveApiEnabled: true });
    await sleep(50);

    // Made 4 bars long, then given a 3-bar loop (bars 2 to 4 of the clip).
    const source = await createArrangementClip(
      ctx.client!,
      EMPTY_MIDI_TRACK,
      "1|1",
      { name: "Short Loop", length: "4bar" },
    );

    await ctx.client!.callTool({
      name: "ppal-live-api",
      arguments: {
        path: `id ${source.id}`,
        operations: [
          { type: "set", property: "loop_start", value: 4 },
          { type: "set", property: "start_marker", value: 4 },
        ],
      },
    });
    await sleep(100);

    const before = await readClipFully(ctx.client!, { id: source.id });

    // The setup itself: a 4-bar clip whose loop is shorter.
    expect(before.arrangementLength).toBe("4bar");
    expect(before.looping).toBe(true);
    expect(before.length).not.toBe("4bar");

    const { data: onLane } = await updateClip(ctx.client!, source.id, {
      toPath: `t${CHILD_TRACK}/l0[1|1]`,
    });

    expect(onLane.detail).toContain("re-created on");
    expect(onLane.detail).not.toContain("length is");

    const laneClip = await readClipFully(ctx.client!, { id: onLane.id });

    expect(laneClip.arrangementLength).toBe("4bar");
    expect(laneClip.length).toBe(before.length);
    expect(laneClip.start).toBe(before.start);
    expect(laneClip.end).toBe(before.end);

    const { data: back } = await updateClip(ctx.client!, onLane.id, {
      toPath: `t${CHILD_TRACK}[9|1]`,
    });

    expect(back.detail).toContain("re-created on");
    expect(back.detail).not.toContain("length is");

    const mainClip = await readClipFully(ctx.client!, { id: back.id });

    expect(mainClip.arrangementLength).toBe("4bar");
    expect(mainClip.length).toBe(before.length);
    expect(mainClip.start).toBe(before.start);
    expect(mainClip.end).toBe(before.end);
  });

  // The loop (4 bars) is longer than what the clip shows (2 bars).
  it("keeps a clip shown shorter than its loop", async () => {
    const source = await createArrangementClip(
      ctx.client!,
      EMPTY_MIDI_TRACK,
      "17|1",
      { name: "Cut Short", length: "4bar" },
    );

    await updateClip(ctx.client!, source.id, { arrangementLength: "2bar" });

    const before = await readClipFully(ctx.client!, { id: source.id });

    expect(before.arrangementLength).toBe("2bar");
    expect(before.looping).toBe(true);

    const { data: onLane } = await updateClip(ctx.client!, source.id, {
      toPath: `t${CHILD_TRACK}/l0[17|1]`,
    });
    const laneClip = await readClipFully(ctx.client!, { id: onLane.id });

    expectSpanKept(onLane.detail, laneClip, before);

    const { data: back } = await updateClip(ctx.client!, onLane.id, {
      toPath: `t${CHILD_TRACK}[25|1]`,
    });
    const mainClip = await readClipFully(ctx.client!, { id: back.id });

    expectSpanKept(back.detail, mainClip, before);
  });
});

// read-clip rounds the length it reports, so echoing it back is a hair off the
// real one. That must count as no change.
describe("arrangementLength equal to the current length", () => {
  it("leaves a looping audio clip as the one clip it was", async () => {
    const audioTrack = 4;
    const before = await readClipFully(ctx.client!, { path: "t4[17|1]" });
    const clipsBefore = await readArrangementClips(ctx.client!, audioTrack);

    expect(before.arrangementLength).toStrictEqual(expect.any(String));

    await updateClip(ctx.client!, before.id, {
      arrangementLength: before.arrangementLength,
    });
    await sleep(200);

    const clipsAfter = await readArrangementClips(ctx.client!, audioTrack);

    expect(clipsAfter.map(({ id }) => id)).toStrictEqual(
      clipsBefore.map(({ id }) => id),
    );
    expect(
      (await readClipFully(ctx.client!, { id: before.id })).arrangementLength,
    ).toBe(before.arrangementLength);
  });
});

/**
 * Check a re-created clip is the length, loop and start/end it was. If Live
 * can't keep the length, the entry's detail must say so.
 * @param detail - The move's entry detail
 * @param clip - The clip as read back after the move
 * @param before - The clip as read before the move
 */
function expectSpanKept(
  detail: string | undefined,
  clip: ReadClipResult,
  before: ReadClipResult,
): void {
  if (clip.arrangementLength === before.arrangementLength) {
    expect(detail).not.toContain("length is");
  } else {
    expect(detail).toContain("length is");
  }

  expect(clip.length).toBe(before.length);
  expect(clip.start).toBe(before.start);
  expect(clip.end).toBe(before.end);
}

interface ClipEntry {
  id: string;
  path: string;
  arrangementLength?: string;
}

/**
 * Make one-bar unlooped MIDI clips on a fresh track.
 * @param positions - Where each starts, as bar|beat
 * @returns The track index and the clips' ids
 */
async function unloopedClips(
  ...positions: string[]
): Promise<{ track: number; ids: string[] }> {
  const track = await createMidiTrack(ctx.client!);
  const made = parseToolResult<ClipEntry | ClipEntry[]>(
    await ctx.client!.callTool({
      name: "ppal-create-clip",
      arguments: {
        path: positions.map((at) => `t${track}[${at}]`).join(","),
        length: "1bar",
        looping: false,
        notes: "C3 1|1,2,3,4",
      },
    }),
  );

  await sleep(100);

  return { track, ids: [made].flat().map((clip) => clip.id) };
}

/**
 * Update a clip's region.
 * @param id - The clip
 * @param region - `start` and/or `length`
 * @returns The clip's entry
 */
async function setRegion(
  id: string,
  region: { start?: string; length?: string },
): Promise<ClipEntry> {
  return parseToolResult<ClipEntry>(
    await ctx.client!.callTool({
      name: "ppal-update-clip",
      arguments: { id, ...region },
    }),
  );
}

/**
 * Read how long a clip is on the timeline.
 * @param id - The clip
 * @returns Its arrangementLength
 */
async function spanOf(id: string): Promise<string | undefined> {
  return parseToolResult<ClipEntry>(
    await ctx.client!.callTool({ name: "ppal-read-clip", arguments: { id } }),
  ).arrangementLength;
}

describe("ppal-update-clip: region of an unlooped arrangement clip", () => {
  it("says the clip grew when nothing is in the way", async () => {
    const { track, ids } = await unloopedClips("1|1");
    const entry = await setRegion(ids[0]!, { start: "1|1", length: "2bar" });

    expect(entry).toStrictEqual({
      id: ids[0],
      path: `t${track}[1|1]`,
      arrangementLength: "2bar",
    });
    expect(await spanOf(ids[0]!)).toBe("2bar");
  });

  it("says the clip is shorter than its region when the next clip stops it", async () => {
    const { track, ids } = await unloopedClips("1|1", "2|1");
    const entry = await setRegion(ids[0]!, { start: "1|1", length: "2bar" });

    expect(entry).toStrictEqual({
      id: ids[0],
      path: `t${track}[1|1]`,
      arrangementLength: "1bar",
    });
    expect(await spanOf(ids[0]!)).toBe("1bar");
  });

  it("says the clip grew when length alone moves its start back", async () => {
    const { track, ids } = await unloopedClips("5|1");
    const entry = await setRegion(ids[0]!, { length: "2bar" });

    expect(entry).toStrictEqual({
      id: ids[0],
      path: `t${track}[5|1]`,
      arrangementLength: "2bar",
    });
  });

  it("stays quiet when the region and the span don't change", async () => {
    const { track, ids } = await unloopedClips("1|1");
    const entry = await setRegion(ids[0]!, { start: "1|1", length: "1bar" });

    expect(entry).toStrictEqual({ id: ids[0], path: `t${track}[1|1]` });
  });
});
