// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * E2E tests for copying part of a clip (`sourceStart`) onto a take lane, and
 * off one onto the main lane.
 *
 * Live's duplicate can't place a clip on a lane or copy a lane clip, so these
 * copies are re-created from a trimmed piece in the holding area. Only a real
 * Set shows that the lane clip plays the range, and that no piece is left on
 * the main lane.
 *
 * Take lanes are append-only, so every test depends on setupMcpTestContext()
 * reopening the Live Set between tests to reset state (no `once`).
 *
 * Uses: e2e-test-set (t8 = empty MIDI track; t5 = audio track)
 *
 * Run with: npm run e2e:mcp -- ppal-duplicate-source-range-take-lanes
 */
import { describe, expect, it } from "vitest";
import {
  parseToolResult,
  setupMcpTestContext,
  sleep,
} from "../../../mcp-test-helpers.ts";
import {
  createClipAndSettle,
  duplicateClipAndSettle,
  moveOffTakeLane,
  readClipFully,
  readTrackClips,
} from "../../helpers/clip-io-test-helpers.ts";
import {
  AUDIO_TRACK,
  DRUM_LOOP_8BAR_FILE,
  EMPTY_MIDI_TRACK,
} from "../../../e2e-test-set.ts";

const ctx = setupMcpTestContext();

// One note at the top of each bar, so the notes say which bars a copy plays.
const BAR_NOTES = "C3 1|1 D3 2|1 E3 3|1 F3 4|1 G3 5|1 A3 6|1 B3 7|1 C4 8|1";
const MIDI = `t${EMPTY_MIDI_TRACK}`;

/**
 * An unlooped 8-bar MIDI clip, one note to a bar.
 * @param path - Where it goes
 * @returns The created clip
 */
function makeEightBars(path: string): Promise<{ id: string }> {
  return createClipAndSettle(ctx.client!, {
    path,
    notes: BAR_NOTES,
    length: "8bar",
    looping: false,
  });
}

/**
 * Copy bars 3-4 of a clip.
 * @param id - The source clip
 * @param toPath - Where the copy goes
 * @returns The copy's entry
 */
function copyBars3To4(
  id: string,
  toPath: string,
): ReturnType<typeof duplicateClipAndSettle> {
  return duplicateClipAndSettle(ctx.client!, id, {
    toPath,
    sourceStart: "3|1",
    arrangementLength: "2bar",
  });
}

/**
 * A looping 4-bar MIDI clip on the main lane at bar 1, one note to a bar.
 * @returns The created clip
 */
function makeFourBarLoop(): Promise<{ id: string }> {
  return createClipAndSettle(ctx.client!, {
    path: `${MIDI}[1|1]`,
    notes: "C3 1|1 D3 2|1 E3 3|1 F3 4|1",
    length: "4bar",
    looping: true,
  });
}

/**
 * Copy 4 bars of a clip from its bar 3 to the first take lane at bar 9.
 * @param id - The source clip
 * @returns The copy's entry
 */
function copyFourBarsFromBar3(
  id: string,
): ReturnType<typeof duplicateClipAndSettle> {
  return duplicateClipAndSettle(ctx.client!, id, {
    toPath: `${MIDI}/l0[9|1]`,
    sourceStart: "3|1",
    arrangementLength: "4bar",
  });
}

/**
 * Check the track holds one clip on its main lane and one on its first take
 * lane, and nothing else there.
 * @param main - The main lane's clip
 * @param main.id - Its id
 * @param main.length - Its arrangement length
 * @param laneClipId - The take lane's clip
 */
async function expectTrackHolds(
  main: { id: string; length: string },
  laneClipId: string,
): Promise<void> {
  const track = await readTrackClips(ctx.client!, EMPTY_MIDI_TRACK);

  expect(track.arrangementClips).toStrictEqual([
    expect.objectContaining({ id: main.id, arrangementLength: main.length }),
  ]);
  expect(track.takeLanes?.[0]?.clips.map(({ id }) => id)).toStrictEqual([
    laneClipId,
  ]);
}

describe("duplicate a range of a clip to and from a take lane", () => {
  it("puts bars 3-4 of an 8-bar clip on a take lane", async () => {
    const source = await makeEightBars(`${MIDI}[1|1]`);
    const copy = await copyBars3To4(source.id, `${MIDI}/l0[9|1]`);
    const read = await readClipFully(ctx.client!, { id: copy.id });

    expect(copy.path).toBe(`${MIDI}/l0[9|1]`);
    expect(copy.detail).toBe("re-created on the take lane");
    expect(read.arrangementLength).toBe("2bar");
    // The clip keeps every note; its start says which bars play.
    expect(read.start).toBe("3|1");

    // The piece it was cut from is gone, and the source is whole.
    await expectTrackHolds({ id: source.id, length: "8bar" }, copy.id);
  });

  // Live 13 shows other bars of a clip that is held in by the one behind it.
  it("plays bars 3-4 with a clip right behind the copy", async () => {
    const source = await makeEightBars(`${MIDI}[1|1]`);
    const neighbour = await createClipAndSettle(ctx.client!, {
      path: `${MIDI}/l0[11|1]`,
      notes: "C3 1|1",
      length: "1bar",
    });
    const copy = await copyBars3To4(source.id, `${MIDI}/l0[9|1]`);
    const read = await readClipFully(ctx.client!, { id: copy.id });
    const behind = await readClipFully(ctx.client!, { id: neighbour.id });

    expect(read.arrangementLength).toBe("2bar");
    expect(read.start).toBe("3|1");
    expect(read).toHaveProperty("plays", "3|1-5|1");
    expect(behind.path).toBe(`${MIDI}/l0[11|1]`);
    expect(behind.arrangementLength).toBe("1bar");
  });

  // The lane copy keeps an end marker past its end, so moving it is the same
  // trap through update-clip.
  it("keeps a trimmed take whole when update-clip moves it to the main lane", async () => {
    const source = await makeEightBars(`${MIDI}[1|1]`);
    const take = await copyBars3To4(source.id, `${MIDI}/l0[9|1]`);
    const moved = await moveOffTakeLane(ctx.client!, take, `${MIDI}[17|1]`);
    const read = await readClipFully(ctx.client!, { id: moved.id });

    expect(read.path).toBe(`${MIDI}[17|1]`);
    expect(read.arrangementLength).toBe("2bar");
    expect(read).toHaveProperty("plays", "3|1-5|1");
  });

  it("puts bars 3-4 of a take-lane clip on the main lane", async () => {
    const source = await makeEightBars(`${MIDI}/l0[1|1]`);
    const copy = await copyBars3To4(source.id, `${MIDI}[9|1]`);
    const read = await readClipFully(ctx.client!, { id: copy.id });

    expect(copy.path).toBe(`${MIDI}[9|1]`);
    expect(copy.detail).toBe("promoted to the main lane by re-creating it");
    expect(read.arrangementLength).toBe("2bar");
    expect(read.start).toBe("3|1");

    // Only the copy is on the main lane: the stand-in and piece are gone. The
    // take stays on its lane, whole.
    await expectTrackHolds({ id: copy.id, length: "2bar" }, source.id);
  });

  it("puts bars 3-4 of a take-lane clip on another take lane", async () => {
    const source = await makeEightBars(`${MIDI}/l0[1|1]`);
    const copy = await copyBars3To4(source.id, `${MIDI}/l1[9|1]`);
    const read = await readClipFully(ctx.client!, { id: copy.id });

    expect(copy.path).toBe(`${MIDI}/l1[9|1]`);
    expect(read.arrangementLength).toBe("2bar");
    expect(read.start).toBe("3|1");
    expect(
      (await readTrackClips(ctx.client!, EMPTY_MIDI_TRACK)).arrangementClips,
    ).toStrictEqual([]);
  });

  it("wraps around the loop of a looping clip on a take lane", async () => {
    const source = await makeFourBarLoop();
    const copy = await copyFourBarsFromBar3(source.id);
    const read = await readClipFully(ctx.client!, { id: copy.id });

    expect(read.arrangementLength).toBe("4bar");
    expect(read.looping).toBe(true);
    expect(read.firstStart).toBe("3|1");
  });

  it("stops a longer copy at the next clip on the lane, and says so", async () => {
    const source = await makeFourBarLoop();

    await createClipAndSettle(ctx.client!, {
      path: `${MIDI}/l0[11|1]`,
      notes: "C3 1|1",
      length: "1bar",
    });

    const copy = await copyFourBarsFromBar3(source.id);
    const read = await readClipFully(ctx.client!, { id: copy.id });

    // 2 bars of the clip are left after bar 3; the lane's next clip starts 2
    // bars in, so the wrap can't grow.
    expect(read.arrangementLength).toBe("2bar");
    expect(copy.detail).toContain("the next clip on the lane starts");
  });

  it("puts bars 3-4 of a warped audio clip on a take lane", async () => {
    const source = await createClipAndSettle(ctx.client!, {
      path: `t${AUDIO_TRACK}[1|1]`,
      sampleFile: DRUM_LOOP_8BAR_FILE,
      warping: true,
    });
    const copy = await copyBars3To4(source.id, `t${AUDIO_TRACK}/l0[17|1]`);
    const read = await readClipFully(ctx.client!, { id: copy.id });

    expect(copy.path).toBe(`t${AUDIO_TRACK}/l0[17|1]`);
    expect(read.arrangementLength).toBe("2bar");
    // Live's "Loop/Warp Short Samples" decides whether the clip loops, and a
    // looping clip says where it starts playing in firstStart.
    expect(read.looping ? read.firstStart : read.start).toBe("3|1");

    // Nothing is left on the main lane but the source.
    expect(
      (await readTrackClips(ctx.client!, AUDIO_TRACK)).arrangementClips,
    ).toStrictEqual([expect.objectContaining({ id: source.id })]);
  });

  it("doesn't say copies that never touch shorten each other", async () => {
    const source = await makeEightBars(`${MIDI}/l0[1|1]`);
    // Each copy is 2 bars, re-created from an 8-bar clip: 9|1 ends at 11|1.
    const result = await ctx.client!.callTool({
      name: "ppal-duplicate",
      arguments: {
        type: "clip",
        id: source.id,
        toPath: `${MIDI}[9|1],${MIDI}[13|1],${MIDI}/l1[9|1],${MIDI}/l1[13|1]`,
        sourceStart: "3|1",
        arrangementLength: "2bar",
      },
    });

    await sleep(100);

    const copies =
      parseToolResult<Array<{ id: string; detail?: string }>>(result);

    expect(copies).toHaveLength(4);

    for (const copy of copies) {
      expect(copy.detail).not.toContain("shortened by");

      const read = await readClipFully(ctx.client!, { id: copy.id });

      expect(read.arrangementLength).toBe("2bar");
    }
  });
});
