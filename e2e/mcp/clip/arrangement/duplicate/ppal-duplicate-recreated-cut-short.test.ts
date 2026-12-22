// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * E2E tests for a whole-clip copy that is re-created (onto a take lane, or off
 * one onto the main lane) and asked for less than the clip's length.
 *
 * Live's duplicate can't make these copies, so they are re-created. Made at the
 * clip's full length and shrunk after, one would clear every clip in that
 * length, including clips the finished copy never reaches. Only a real Set shows
 * the neighbours survive.
 *
 * Take lanes are append-only, so every test depends on setupMcpTestContext()
 * reopening the Live Set between tests to reset state (no `once`).
 *
 * Uses: e2e-test-set (t8 = empty MIDI track; t5 = audio track)
 *
 * Run with: npm run e2e:mcp -- ppal-duplicate-recreated-cut-short
 */
import { describe, expect, it } from "vitest";
import {
  AUDIO_TRACK,
  DRUM_LOOP_8BAR_FILE,
  EMPTY_MIDI_TRACK,
} from "../../../e2e-test-set.ts";
import {
  parseToolResult,
  setupMcpTestContext,
  sleep,
} from "../../../mcp-test-helpers.ts";
import {
  createClipAndSettle,
  duplicateClipAndSettle,
  readClipFully,
  readTrackClips,
} from "../../helpers/clip-io-test-helpers.ts";
import { lengthBeats } from "../../helpers/arrangement-clip-query-test-helpers.ts";

const ctx = setupMcpTestContext();

const BAR_NOTES = "C3 1|1 D3 2|1 E3 3|1 F3 4|1 G3 5|1 A3 6|1 B3 7|1 C4 8|1";
const MIDI = `t${EMPTY_MIDI_TRACK}`;
const AUDIO = `t${AUDIO_TRACK}`;

/** @returns How many clips the first take lane of the MIDI track holds */
async function laneClipCount(): Promise<number> {
  const track = await readTrackClips(ctx.client!, EMPTY_MIDI_TRACK);

  return track.takeLanes?.[0]?.clips.length ?? 0;
}

/**
 * An 8-bar MIDI clip, one note to a bar.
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
 * A one-bar MIDI clip, to sit just past a copy.
 * @param path - Where it goes
 * @returns The created clip
 */
function makeOneBar(path: string): Promise<{ id: string }> {
  return createClipAndSettle(ctx.client!, {
    path,
    notes: "C3 1|1",
    length: "1bar",
  });
}

/**
 * A warped audio clip of the 8-bar loop. See loopBars for its real length.
 * @param path - Where it goes
 * @returns The created clip
 */
function makeAudio(path: string): Promise<{ id: string }> {
  return createClipAndSettle(ctx.client!, {
    path,
    sampleFile: DRUM_LOOP_8BAR_FILE,
    warping: true,
  });
}

/**
 * How many bars Live made the loop. Never assume 8: with "Loop/Warp Short
 * Samples" on Auto, Live finds the loop's own tempo and makes 8 bars. With it
 * unwarped, the loop's 20 seconds fill 9 bars at 108 BPM and 5 at 60 BPM.
 * @param id - A clip from makeAudio
 * @returns Its length in bars of 4/4
 */
async function loopBars(id: string): Promise<number> {
  return lengthBeats(await readClipFully(ctx.client!, { id })) / 4;
}

/**
 * Copy a clip, asking for 2 bars.
 * @param id - The source clip
 * @param toPath - Where the copy goes
 * @returns The copy's entry
 */
function copyOne(
  id: string,
  toPath: string,
): Promise<{ id: string; detail?: string }> {
  return duplicateClipAndSettle(ctx.client!, id, {
    toPath,
    arrangementLength: "2bar",
  });
}

/**
 * Check a clip is still where and as long as it was made.
 * @param id - The clip
 * @param start - Where it starts
 * @param length - How long it is
 */
async function expectClip(
  id: string,
  start: string,
  length: string,
): Promise<void> {
  const read = await readClipFully(ctx.client!, { id });

  expect(read.path).toContain(`[${start}]`);
  expect(read.arrangementLength).toBe(length);
}

/**
 * Check a copy on the audio lane is 2 bars long, and says it cut the clip that
 * was inside the loop's full length. The note names that clip by its new start.
 * @param copy - The copy's entry
 * @param start - The bar the copy starts at
 * @param bars - The loop's full length, from loopBars
 */
async function expectCutNeighbour(
  copy: { id: string; detail?: string },
  start: number,
  bars: number,
): Promise<void> {
  expect(copy.detail).toContain(
    `shortened the clip at ${AUDIO}/l0[${start + bars}|1]`,
  );
  await expectClip(copy.id, `${start}|1`, "2bar");
}

/**
 * Copy an 8-bar clip to several places, each 2 bars long.
 * @param id - The source clip
 * @param toPath - The destinations
 * @returns One entry per copy
 */
async function copyTwoBars(
  id: string,
  toPath: string,
): Promise<Array<{ id: string; detail?: string }>> {
  const result = await ctx.client!.callTool({
    name: "ppal-duplicate",
    arguments: { type: "clip", id, toPath, arrangementLength: "2bar" },
  });

  await sleep(100);

  return parseToolResult<Array<{ id: string; detail?: string }>>(result);
}

describe("a re-created copy asked for less than the clip", () => {
  it("leaves a lane clip just past the copy's end alone, on a take lane", async () => {
    const source = await makeEightBars(`${MIDI}[1|1]`);
    const neighbour = await makeOneBar(`${MIDI}/l0[7|1]`);
    const copy = await copyOne(source.id, `${MIDI}/l0[5|1]`);

    expect(copy.detail).toBe("re-created on the take lane");
    await expectClip(copy.id, "5|1", "2bar");
    await expectClip(neighbour.id, "7|1", "1bar");
    expect(await laneClipCount()).toBe(2);
  });

  it("leaves a main-lane clip just past the copy's end alone, off a take lane", async () => {
    const source = await makeEightBars(`${MIDI}/l0[1|1]`);
    const neighbour = await makeOneBar(`${MIDI}[7|1]`);
    const copy = await copyOne(source.id, `${MIDI}[5|1]`);

    expect(copy.detail).toBe("promoted to the main lane by re-creating it");
    await expectClip(copy.id, "5|1", "2bar");
    await expectClip(neighbour.id, "7|1", "1bar");

    const track = await readTrackClips(ctx.client!, EMPTY_MIDI_TRACK);

    expect(track.arrangementClips?.map(({ id }) => id)).toStrictEqual(
      expect.arrayContaining([copy.id, neighbour.id]),
    );
  });

  it("makes both of two copies written in reverse order, on the main lane", async () => {
    const source = await makeEightBars(`${MIDI}/l0[1|1]`);
    const copies = await copyTwoBars(source.id, `${MIDI}[17|1],${MIDI}[13|1]`);

    expect(copies.map(({ detail }) => detail)).toStrictEqual([
      "promoted to the main lane by re-creating it",
      "promoted to the main lane by re-creating it",
    ]);
    await expectClip(copies[0]!.id, "17|1", "2bar");
    await expectClip(copies[1]!.id, "13|1", "2bar");
  });

  it("makes both of two copies written in reverse order, on a take lane", async () => {
    const source = await makeEightBars(`${MIDI}[1|1]`);
    const copies = await copyTwoBars(
      source.id,
      `${MIDI}/l0[17|1],${MIDI}/l0[13|1]`,
    );

    expect(copies.map(({ detail }) => detail)).toStrictEqual([
      "re-created on the take lane",
      "re-created on the take lane",
    ]);
    await expectClip(copies[0]!.id, "17|1", "2bar");
    await expectClip(copies[1]!.id, "13|1", "2bar");
    expect(await laneClipCount()).toBe(2);
  });

  it("keeps a looping clip's neighbour just past the copy's end", async () => {
    const source = await createClipAndSettle(ctx.client!, {
      path: `${MIDI}[1|1]`,
      notes: "C3 1|1 D3 2|1 E3 3|1 F3 4|1",
      length: "4bar",
      looping: true,
    });
    const neighbour = await makeOneBar(`${MIDI}/l0[7|1]`);
    const copy = await copyOne(source.id, `${MIDI}/l0[5|1]`);

    await expectClip(copy.id, "5|1", "2bar");
    await expectClip(neighbour.id, "7|1", "1bar");
  });

  it("keeps an audio clip just past the copy's end whole, off a take lane", async () => {
    const source = await makeAudio(`${AUDIO}[1|1]`);
    const bars = await loopBars(source.id);
    // A take-lane source to promote from.
    const take = await duplicateClipAndSettle(ctx.client!, source.id, {
      toPath: `${AUDIO}/l0[1|1]`,
    });
    const neighbour = await makeAudio(`${AUDIO}[27|1]`);
    const copy = await copyOne(take.id, `${AUDIO}[25|1]`);

    expect(copy.detail).not.toContain("shortened");
    await expectClip(copy.id, "25|1", "2bar");
    await expectClip(neighbour.id, "27|1", `${bars}bar`);
  });

  // Live makes audio on a lane the whole sample long, so a neighbour inside
  // that stretch is cut, and the copy's entry says so.
  it("says the clip it cut, for audio onto a take lane", async () => {
    const source = await makeAudio(`${AUDIO}[1|1]`);
    const bars = await loopBars(source.id);

    await makeAudio(`${AUDIO}/l0[27|1]`);

    const copy = await copyOne(source.id, `${AUDIO}/l0[25|1]`);

    await expectCutNeighbour(copy, 25, bars);
  });

  // On Auto the loop is 8 bars warped but 9 bars of seconds at the Set's tempo.
  // Live makes it 8 bars long, so a clip in the ninth bar is untouched. With the
  // setting unwarped both are 9 bars, so only Auto tells them apart.
  it("leaves alone a clip past the warped length, for audio onto a take lane", async () => {
    const source = await makeAudio(`${AUDIO}[1|1]`);
    const bars = await loopBars(source.id);
    const neighbour = await makeAudio(`${AUDIO}/l0[${25 + bars}|1]`);
    const copy = await copyOne(source.id, `${AUDIO}/l0[25|1]`);

    expect(copy.detail ?? "").not.toMatch(/overwrote|shortened/);
    await expectClip(neighbour.id, `${25 + bars}|1`, `${bars}bar`);
    await expectClip(copy.id, "25|1", "2bar");
  });

  // At a slow tempo the sample's seconds are fewer beats than its warped
  // length, and Live still clears the warped length. This too needs Auto to tell
  // the two apart.
  it("says the clip it cut past the sample's seconds, at a slow tempo", async () => {
    await ctx.client!.callTool({
      name: "ppal-update-live-set",
      arguments: { tempo: 60 },
    });

    const source = await makeAudio(`${AUDIO}[1|1]`);
    const bars = await loopBars(source.id);

    // Two bars before the copy's full length ends: 31|1 on Auto.
    await makeAudio(`${AUDIO}/l0[${23 + bars}|1]`);

    const copy = await copyOne(source.id, `${AUDIO}/l0[25|1]`);

    await expectCutNeighbour(copy, 25, bars);
  });

  it("makes audio copies in reverse order at a slow tempo, none cut", async () => {
    await ctx.client!.callTool({
      name: "ppal-update-live-set",
      arguments: { tempo: 60 },
    });

    const source = await makeAudio(`${AUDIO}[1|1]`);
    const copies = await copyTwoBars(
      source.id,
      `${AUDIO}/l0[31|1],${AUDIO}/l0[25|1]`,
    );

    await expectClip(copies[0]!.id, "31|1", "2bar");
    await expectClip(copies[1]!.id, "25|1", "2bar");
  });

  it("says the clip it cut, for part of audio onto a take lane", async () => {
    const source = await makeAudio(`${AUDIO}[1|1]`);
    const bars = await loopBars(source.id);

    await makeAudio(`${AUDIO}/l0[47|1]`);

    const copy = await duplicateClipAndSettle(ctx.client!, source.id, {
      toPath: `${AUDIO}/l0[45|1]`,
      sourceStart: "3|1",
      arrangementLength: "2bar",
    });

    await expectCutNeighbour(copy, 45, bars);
  });

  it("makes audio copies in reverse order onto a take lane, none cut", async () => {
    const source = await makeAudio(`${AUDIO}[1|1]`);
    const copies = await copyTwoBars(
      source.id,
      `${AUDIO}/l0[17|1],${AUDIO}/l0[13|1]`,
    );

    for (const copy of copies) {
      expect(copy.detail).not.toMatch(/overwrote|shortened/);
    }

    await expectClip(copies[0]!.id, "17|1", "2bar");
    await expectClip(copies[1]!.id, "13|1", "2bar");
  });

  // The copy ends at bar 27 but is made the whole file long, so it would cut
  // the second source before its turn.
  it("refuses audio onto a take lane ahead of a later source on it", async () => {
    const first = await makeAudio(`${AUDIO}[1|1]`);
    const bars = await loopBars(first.id);
    const second = await makeAudio(`${AUDIO}/l0[29|1]`);

    const result = await ctx.client!.callTool({
      name: "ppal-duplicate",
      arguments: {
        type: "clip",
        id: `${first.id},${second.id}`,
        toPath: `${AUDIO}/l0[25|1],${AUDIO}[41|1]`,
        arrangementLength: "2bar",
      },
    });

    expect(JSON.stringify(result)).toContain("could cut id");
    await expectClip(second.id, "29|1", `${bars}bar`);
  });

  // Live may shorten the new clip or overwrite the one in the way; the entry
  // and the clip's length must agree either way.
  it("says what a lane clip that lands short ran into", async () => {
    const source = await makeEightBars(`${MIDI}[1|1]`);

    await makeOneBar(`${MIDI}/l0[6|1]`);

    const copy = await duplicateClipAndSettle(ctx.client!, source.id, {
      toPath: `${MIDI}/l0[5|1]`,
      arrangementLength: "4bar",
    });
    const length = /length is (\w+)/.exec(copy.detail ?? "")?.[1];

    if (length != null) {
      await expectClip(copy.id, "5|1", length);
    } else {
      expect(copy.detail).toContain("overwrote the clip at");
      await expectClip(copy.id, "5|1", "4bar");
    }
  });

  it("still says what a copy that really reaches a clip overwrote", async () => {
    const source = await makeEightBars(`${MIDI}[1|1]`);

    await makeOneBar(`${MIDI}/l0[7|1]`);

    const copy = await duplicateClipAndSettle(ctx.client!, source.id, {
      toPath: `${MIDI}/l0[5|1]`,
      arrangementLength: "4bar",
    });

    expect(copy.detail).toContain("overwrote the clip at");
  });
});
