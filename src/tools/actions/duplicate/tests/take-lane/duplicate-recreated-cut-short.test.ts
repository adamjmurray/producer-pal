// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A copy Live's arrangement duplicate can't make (onto a take lane, or off one)
// is re-created. Asked for less than the clip, it is cut to that length in the
// holding area first, so it never clears clips the finished copy doesn't reach.

import { beforeEach, describe, expect, it, vi } from "vitest";
import "../duplicate-mocks-test-helpers.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  lookupMockObject,
  type RegisteredMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  registerTakeLaneTrack,
  type TakeLaneTrackOptions,
} from "#src/tools/shared/arrangement/tests/helpers/take-lane-test-helpers.ts";

vi.mock(import("#src/shared/max/v8-max-console.ts"), () => ({
  maxError: vi.fn(),
  maxLog: vi.fn(),
  emitWarning: vi.fn(),
}));

import { duplicate } from "#src/tools/actions/duplicate/duplicate.ts";
import { cutCopiesInHolding } from "./duplicate-cut-short-test-helpers.ts";
import {
  registerArrangementSource,
  registerLiveSet,
  registerTakeLaneSource,
} from "#src/tools/actions/duplicate/helpers/duplicate-take-lane-test-helpers.ts";
import { createShortenedClipInHoldingMock, updateClipMock } from "../setup.ts";

type Entry = { id: string; path: string; created?: string; detail?: string };

// An 8-bar clip: 32 beats.
const EIGHT_BARS = {
  length: 32,
  end_time: 32,
  loop_end: 32,
  end_marker: 32,
  looping: 0,
};
const AUDIO = {
  is_midi_clip: 0,
  is_audio_clip: 1,
  file_path: "/s/loop.wav",
  warping: 0,
};
const PROMOTED = "promoted to the main lane by re-creating it";
const ON_LANE = "re-created on the take lane";
// A bar long, starting at bar 7: just past a 2-bar copy at bar 5.
const NEIGHBOUR = { start: 24, end: 28 };

/**
 * @param laneIndex - The take lane, or null for the main lane
 * @returns Where each clip on the lane starts, in order, holding area aside
 */
function laneStarts(laneIndex: number | null = 0): number[] {
  const lane = lookupMockObject(
    undefined,
    laneIndex == null
      ? livePath.track(0)
      : livePath.track(0).takeLane(laneIndex),
  );

  const ids = (lane?.properties.arrangement_clips ?? []) as string[];

  return ids
    .filter((id) => id !== "id")
    .map((id) => lookupMockObject(id)?.properties.start_time as number)
    .filter((start) => start < 100)
    .toSorted((x, y) => x - y);
}

/**
 * @param toPath - The destinations
 * @param arrangementLength - One length, or one per destination
 * @param id - The source clip
 * @returns The entries
 */
async function copyAll(
  toPath: string,
  arrangementLength: string,
  id: string,
): Promise<Entry[]> {
  const result = await duplicate({
    type: "clip",
    id,
    toPath,
    arrangementLength,
  });

  return (Array.isArray(result) ? result : [result]) as Entry[];
}

/**
 * Set up a track for a copy onto a take lane, from a main-lane source.
 * @param midi - Whether the source is MIDI
 * @param options - The track's options
 * @param extra - The source's properties
 * @returns The track
 */
function laneSetup(
  midi: boolean,
  options: TakeLaneTrackOptions = {},
  extra: Record<string, unknown> = {},
): RegisteredMockObject {
  const track = registerTakeLaneTrack({
    initialLanes: 1,
    hasMidiInput: midi ? 1 : 0,
    initialLaneClips: [[NEIGHBOUR]],
    ...options,
  });

  registerArrangementSource(midi, undefined, {
    extraProps: { ...(midi ? {} : AUDIO), ...EIGHT_BARS, ...extra },
  });
  cutCopiesInHolding(track, midi);

  return track;
}

/**
 * @param copies - How many copies were each cut to the length asked for
 * @param beats - That length, 2 bars unless told otherwise
 */
function expectCutToAskedLength(copies: number, beats = 8): void {
  expect(createShortenedClipInHoldingMock).toHaveBeenCalledTimes(copies);

  for (const [, , cutTo] of createShortenedClipInHoldingMock.mock.calls) {
    expect(cutTo).toBe(beats);
  }
}

beforeEach(() => {
  registerLiveSet();
});

describe("a take-lane clip promoted to the main lane, asked for less than its length", () => {
  /**
   * @param midi - Whether the take-lane clip is MIDI
   * @param extra - The clip's properties
   * @param neighbours - Clips on the main lane
   * @returns The track
   */
  function promoteSetup(
    midi = true,
    extra: Record<string, unknown> = {},
    neighbours = [NEIGHBOUR],
  ): RegisteredMockObject {
    const track = registerTakeLaneTrack({
      initialLanes: 1,
      hasMidiInput: midi ? 1 : 0,
      clipLength: 32,
      mainLaneClips: neighbours,
    });

    registerTakeLaneSource({ ...(midi ? {} : AUDIO), ...EIGHT_BARS, ...extra });
    cutCopiesInHolding(track, midi);

    return track;
  }

  it("leaves a clip just past the copy's end alone", async () => {
    const track = promoteSetup();

    const [copy] = await copyAll("t0[5|1]", "2bar", "tl_src_clip");

    expect(copy?.detail).toBe(PROMOTED);
    // The copy is cut to 2 bars, not made at the clip's 8 and shrunk.
    expect(createShortenedClipInHoldingMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      8,
      expect.any(Number),
      true,
      expect.anything(),
    );
    expect(track.call).not.toHaveBeenCalledWith("create_midi_clip", 16, 32);
    expect(laneStarts(null)).toStrictEqual([16, 24]);
  });

  it("makes two copies in reverse order, both there", async () => {
    const track = promoteSetup(true, {}, []);

    const entries = await copyAll("t0[17|1],t0[15|1]", "2bar", "tl_src_clip");

    expect(entries.map(({ detail }) => detail)).toStrictEqual([
      PROMOTED,
      PROMOTED,
    ]);
    expect(laneStarts(null)).toStrictEqual([56, 64]);
    expectCutToAskedLength(2);
    // Neither is made at the clip's own 32 beats and shrunk after.
    expect(track.call).not.toHaveBeenCalledWith("create_midi_clip", 56, 32);
    expect(track.call).not.toHaveBeenCalledWith("create_midi_clip", 64, 32);
  });

  it("promotes an audio clip the same way", async () => {
    promoteSetup(false);

    const [copy] = await copyAll("t0[5|1]", "2bar", "tl_src_clip");

    expect(copy?.detail).toBe(PROMOTED);
    expect(laneStarts(null)).toStrictEqual([16, 24]);
  });

  it("promotes a looping clip the same way", async () => {
    promoteSetup(true, { looping: 1 });

    const [copy] = await copyAll("t0[5|1]", "2bar", "tl_src_clip");

    expect(copy?.detail).toBe(PROMOTED);
    expect(laneStarts(null)).toStrictEqual([16, 24]);
  });

  it("doesn't say the stand-in came out shorter, as the copy isn't it", async () => {
    const track = promoteSetup(true, {}, []);
    const create = track.methods.create_midi_clip as (
      ...args: unknown[]
    ) => unknown;
    let first = true;

    // Live shortens the stand-in the take-lane clip is cut from.
    track.methods.create_midi_clip = (start, length) => {
      const shortened = first ? 24 : length;

      first = false;

      return create(start, shortened);
    };

    const [copy] = await copyAll("t0[5|1]", "2bar", "tl_src_clip");

    expect(copy?.detail).toBe(PROMOTED);
  });

  it("still says what a copy that really reaches a clip overwrote", async () => {
    promoteSetup();

    // 4 bars from bar 5 run over the clip at bar 7.
    const [copy] = await copyAll("t0[5|1]", "4bar", "tl_src_clip");

    expect(copy?.detail).toBe(`${PROMOTED}; overwrote the clip at t0[7|1]`);
    expect(laneStarts(null)).toStrictEqual([16]);
  });

  it("keeps a copy asked for more than the clip as it was", async () => {
    promoteSetup(true, {
      end_time: 16,
      length: 16,
      loop_end: 16,
      end_marker: 16,
    });

    await copyAll("t0[5|1]", "8bar", "tl_src_clip");

    expect(createShortenedClipInHoldingMock).not.toHaveBeenCalled();
    expect(updateClipMock).toHaveBeenCalledWith(
      expect.objectContaining({ arrangementLength: "8bar" }),
      expect.anything(),
    );
  });

  it("says nothing about the notes the end cuts, as a plain shorter copy doesn't", async () => {
    promoteSetup(true, { looping: 0 });

    const [copy] = await copyAll("t0[5|1]", "2bar", "tl_src_clip");

    expect(copy?.detail).not.toContain("crossed");
  });
});

describe("a clip re-created on a take lane, asked for less than its length", () => {
  it("leaves a lane clip just past the copy's end alone", async () => {
    const track = laneSetup(true);

    const [copy] = await copyAll("t0/l0[5|1]", "2bar", "src_clip");

    expect(copy?.detail).toBe(ON_LANE);
    expect(createShortenedClipInHoldingMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      8,
      expect.any(Number),
      true,
      expect.anything(),
    );
    expect(laneStarts()).toStrictEqual([16, 24]);
    // Only the 2-bar piece is made on the lane.
    const lane = lookupMockObject(undefined, livePath.track(0).takeLane(0));

    expect(lane?.call).toHaveBeenCalledWith("create_midi_clip", 16, 8);
    expect(lane?.call).not.toHaveBeenCalledWith("create_midi_clip", 16, 32);
    expect(track.call).toHaveBeenCalledWith(
      "delete_clip",
      "id holding_clip_id",
    );
  });

  it("makes two copies in reverse order, both there", async () => {
    laneSetup(true, { initialLaneClips: [] });

    const entries = await copyAll(
      "t0/l0[17|1],t0/l0[15|1]",
      "2bar",
      "src_clip",
    );

    expect(entries.map(({ detail }) => detail)).toStrictEqual([
      ON_LANE,
      ON_LANE,
    ]);
    expect(laneStarts()).toStrictEqual([56, 64]);
    expectCutToAskedLength(2);

    const lane = lookupMockObject(undefined, livePath.track(0).takeLane(0));

    expect(lane?.call).not.toHaveBeenCalledWith("create_midi_clip", 56, 32);
    expect(lane?.call).not.toHaveBeenCalledWith("create_midi_clip", 64, 32);
  });

  // Live makes audio on a lane as long as its sample, so it isn't cut first.
  it("re-creates audio on a lane whole, not from a cut piece", async () => {
    laneSetup(false, { clipLength: 8 });

    const [copy] = await copyAll("t0/l0[5|1]", "2bar", "src_clip");

    expect(copy?.detail).toBe(ON_LANE);
    expect(createShortenedClipInHoldingMock).not.toHaveBeenCalled();
    expect(laneStarts()).toStrictEqual([16, 24]);
  });

  it("says so when the lane clip lands shorter than asked", async () => {
    laneSetup(true, { initialLaneClips: [] });

    const lane = lookupMockObject(undefined, livePath.track(0).takeLane(0));
    const create = lane?.methods.create_midi_clip as (
      ...args: unknown[]
    ) => unknown;

    // Live stops the new clip a bar short of what was asked.
    (lane as RegisteredMockObject).methods.create_midi_clip = (start, length) =>
      create(start, (length as number) - 4);

    const [copy] = await copyAll("t0/l0[5|1]", "2bar", "src_clip");

    expect(copy?.detail).toContain("length is 1bar, not 2bar");
    expect(copy?.detail).toContain("Live shortened the new clip");
  });

  it("re-creates a looping clip at the length asked for", async () => {
    laneSetup(true, {}, { looping: 1 });

    const [copy] = await copyAll("t0/l0[5|1]", "2bar", "src_clip");

    expect(copy?.detail).toBe(ON_LANE);
    expect(laneStarts()).toStrictEqual([16, 24]);
  });

  it("still says what a copy that really reaches a lane clip overwrote", async () => {
    laneSetup(true);

    const [copy] = await copyAll("t0/l0[5|1]", "4bar", "src_clip");

    expect(copy?.detail).toBe(`${ON_LANE}; overwrote the clip at t0/l0[7|1]`);
    expect(laneStarts()).toStrictEqual([16]);
  });

  it("says a later copy cut an earlier one that it really reaches", async () => {
    laneSetup(true, { initialLaneClips: [] });

    const entries = await copyAll(
      "t0/l0[5|1],t0/l0[7|1]",
      "4bar,1bar",
      "src_clip",
    );

    expect(entries[0]?.detail).toContain("shortened by t0/l0[7|1] later");
  });

  it("keeps a copy asked for more than the clip as it was", async () => {
    laneSetup(true, { initialLaneClips: [] }, { end_time: 16, length: 16 });

    await copyAll("t0/l0[5|1]", "8bar", "src_clip");

    expect(createShortenedClipInHoldingMock).not.toHaveBeenCalled();
    expect(updateClipMock).toHaveBeenCalledWith(
      expect.objectContaining({ arrangementLength: "8bar" }),
      expect.anything(),
    );
  });
});

describe("a cut-short copy that fails", () => {
  // A take-lane source has no spare: each copy's stand-in is made from the
  // source as the copy before it left it. Each copy starts at the source's own
  // start, which a copy landing further in doesn't reach.
  it("copies a lane clip over itself, each cut from the source", async () => {
    const track = registerTakeLaneTrack({
      initialLanes: 1,
      hasMidiInput: 1,
      clipLength: 32,
    });

    registerTakeLaneSource(EIGHT_BARS);
    cutCopiesInHolding(track);

    const entries = await copyAll(
      "t0/l0[3|1],t0/l0[5|1]",
      "1bar",
      "tl_src_clip",
    );

    expect(entries.map(({ detail }) => detail)).toStrictEqual([
      ON_LANE,
      ON_LANE,
    ]);
    expect(createShortenedClipInHoldingMock).toHaveBeenCalledTimes(2);

    expectCutToAskedLength(2, 4);

    const lane = lookupMockObject(undefined, livePath.track(0).takeLane(0));

    expect(lane?.call).not.toHaveBeenCalledWith("create_midi_clip", 8, 32);
    expect(lane?.call).not.toHaveBeenCalledWith("create_midi_clip", 16, 32);
  });

  it("removes the holding copy and says the clip is incomplete, not unsized", async () => {
    const track = laneSetup(true, { postCreateFails: true });

    const [copy] = await copyAll("t0/l0[5|1]", "2bar", "src_clip");

    expect(copy?.detail).toContain("the take-lane copy is incomplete");
    expect(copy?.detail).not.toContain("not resized");
    expect(track.call).toHaveBeenCalledWith(
      "delete_clip",
      "id holding_clip_id",
    );
  });

  it("removes the holding copy when the lane clip can't be made", async () => {
    const track = laneSetup(true, { clipCreationFails: true });

    await expect(copyAll("t0/l0[5|1]", "2bar", "src_clip")).rejects.toThrow(
      "the take-lane copy failed",
    );
    expect(track.call).toHaveBeenCalledWith(
      "delete_clip",
      "id holding_clip_id",
    );
  });
});
