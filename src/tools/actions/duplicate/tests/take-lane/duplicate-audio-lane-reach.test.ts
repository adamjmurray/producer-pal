// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Live makes an audio clip on a take lane the whole file long and clears that
// stretch of the lane, whatever length the copy is trimmed to after. So the
// copy says what it hit across that length, and is made ahead of the copies of
// its call that start past it: how far it clears can't be known first.

import { beforeEach, describe, expect, it, vi } from "vitest";
import "../duplicate-mocks-test-helpers.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  lookupMockObject,
  registerMockObject,
  type RegisteredMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { registerTakeLaneTrack } from "#src/tools/shared/arrangement/tests/helpers/take-lane-test-helpers.ts";

vi.mock(import("#src/shared/max/v8-max-console.ts"), () => ({
  maxError: vi.fn(),
  maxLog: vi.fn(),
  emitWarning: vi.fn(),
}));

import { duplicate } from "#src/tools/actions/duplicate/duplicate.ts";
import { createShortenedClipInHoldingMock, updateClipMock } from "../setup.ts";
import { cutCopiesInHolding } from "./duplicate-cut-short-test-helpers.ts";

type Entry = { id: string; path: string; detail?: string };

// An 8-bar sample (32 beats at 120 bpm) played by a 4-bar clip.
const SAMPLE_SECONDS = 16;
const AUDIO = {
  is_midi_clip: 0,
  is_audio_clip: 1,
  is_arrangement_clip: 1,
  file_path: "/s/loop.wav",
  warping: 1,
  warp_mode: 0,
  looping: 0,
  length: 16,
  start_time: 0,
  end_time: 16,
  loop_start: 0,
  loop_end: 16,
  start_marker: 0,
  end_marker: 16,
  signature_numerator: 4,
  signature_denominator: 4,
  sample_length: SAMPLE_SECONDS * 48000,
  sample_rate: 48000,
};

/** A 5-bar clip at bar 10: starts past the 4-bar source, inside the 8-bar sample. */
const NEIGHBOUR = { start: 36, end: 56 };

/**
 * @param laneClips - The clips already on the first take lane
 * @param source - Where the source lives: the main lane or the take lane
 * @param made - How long the lane makes an audio clip, and where the source is
 * @param made.clipLength - Beats; the sample's seconds are 32
 * @param made.sourceStart - Where the 4-bar source starts, in beats
 */
function setUp(
  laneClips: Array<{ start: number; end: number }>,
  source: "main" | "lane" = "main",
  { clipLength = 32, sourceStart = 0 } = {},
): RegisteredMockObject {
  registerMockObject("live-set", {
    path: livePath.liveSet,
    properties: {
      signature_numerator: 4,
      signature_denominator: 4,
      tempo: 120,
    },
  });
  registerMockObject("src_clip", {
    path:
      source === "main"
        ? livePath.track(0).arrangementClip(0)
        : livePath.track(0).takeLane(0).arrangementClip(0),
    type: "Clip",
    properties: {
      ...AUDIO,
      start_time: sourceStart,
      end_time: sourceStart + 16,
    },
  });

  // The lane makes an audio clip as long as the sample.
  return registerTakeLaneTrack({
    initialLanes: 1,
    hasMidiInput: 0,
    clipLength,
    trimsPartialOverlaps: true,
    initialLaneClips: [laneClips],
  });
}

/**
 * @param toPath - The destinations
 * @param extra - More duplicate args
 * @returns The entries
 */
async function copyTo(
  toPath: string,
  extra: Record<string, unknown> = {},
): Promise<Entry[]> {
  const result = await duplicate({
    type: "clip",
    id: "src_clip",
    toPath,
    arrangementLength: "2bar",
    ...extra,
  });

  return (Array.isArray(result) ? result : [result]) as Entry[];
}

/** @returns Where each clip on the first take lane starts */
function laneStarts(): number[] {
  const lane = lookupMockObject(undefined, livePath.track(0).takeLane(0));
  const ids = (lane?.properties.arrangement_clips ?? []) as string[];

  return ids
    .filter((id) => id !== "id")
    .map((id) => lookupMockObject(id)?.properties.start_time as number)
    .toSorted((x, y) => x - y);
}

/** @returns The starts the first take lane was told to make audio clips at */
function madeAt(): number[] {
  const lane = lookupMockObject(undefined, livePath.track(0).takeLane(0));

  return (lane?.call.mock.calls ?? [])
    .filter(([method]) => method === "create_audio_clip")
    .map(([, , start]) => start as number);
}

beforeEach(() => {
  // Live trims the whole-sample clip to the length asked for.
  updateClipMock.mockImplementation(({ ids }) => {
    const clip = lookupMockObject(ids);

    if (clip != null) {
      clip.properties.end_time = (clip.properties.start_time as number) + 8;
    }

    return Promise.resolve([{ id: ids }]);
  });
});

describe("an audio copy onto a take lane, asked for less than the sample", () => {
  it("says what the whole sample's length cleared past the copy's end", async () => {
    setUp([NEIGHBOUR]);

    const [copy] = await copyTo("t0/l0[5|1]");

    expect(copy?.detail).toContain("shortened the clip at t0/l0[13|1]");
    expect(createShortenedClipInHoldingMock).not.toHaveBeenCalled();
  });

  it("says the same for a copy from partway into the clip", async () => {
    const track = setUp([NEIGHBOUR]);

    cutCopiesInHolding(track, false);

    const [copy] = await copyTo("t0/l0[5|1]", { sourceStart: "2|1" });

    expect(copy?.detail).toContain("shortened the clip at t0/l0[13|1]");
  });

  it("leaves a clip past the sample alone", async () => {
    setUp([{ start: 60, end: 80 }]);

    const [copy] = await copyTo("t0/l0[5|1]");

    expect(copy?.detail).not.toContain("overwrote");
    expect(laneStarts()).toContain(60);
  });

  it("makes copies in ascending order, so none cuts into another", async () => {
    setUp([]);

    const entries = await copyTo("t0/l0[17|1],t0/l0[13|1]");

    expect(madeAt()).toStrictEqual([48, 64]);
    expect(laneStarts()).toStrictEqual([48, 64]);

    for (const entry of entries) {
      expect(entry.detail).not.toMatch(/overwr|shortened/);
    }

    // Reported in the order named.
    expect(entries.map(({ path }) => path)).toStrictEqual([
      "t0/l0[17|1]",
      "t0/l0[13|1]",
    ]);
  });

  // In a Set slower than the file, the warped clip is longer than the sample's
  // seconds: here 12 bars, not 8.
  it("makes copies in ascending order past the sample's seconds too", async () => {
    setUp([], "main", { clipLength: 48 });

    const entries = await copyTo("t0/l0[23|1],t0/l0[13|1]");

    expect(madeAt()).toStrictEqual([48, 88]);
    expect(laneStarts()).toStrictEqual([48, 88]);

    for (const entry of entries) {
      expect(entry.detail).not.toMatch(/overwr|shortened/);
    }
  });

  it("makes a copy that may clear its source last, past the sample's seconds", async () => {
    setUp([], "lane", { clipLength: 48, sourceStart: 40 });

    // The copy at 1|1 clears to beat 48, into the source at beat 40.
    await copyTo("t0/l0[1|1],t0/l0[21|1]");

    expect(madeAt()).toStrictEqual([80, 0]);
  });

  it("keeps the order named for copies that overlap", async () => {
    setUp([]);

    await copyTo("t0/l0[14|1],t0/l0[13|1]");

    expect(madeAt()).toStrictEqual([52, 48]);
  });

  it("keeps the order for copies already ascending", async () => {
    setUp([]);

    await copyTo("t0/l0[13|1],t0/l0[17|1]");

    expect(madeAt()).toStrictEqual([48, 64]);
  });

  it("makes a copy on its own source last even when that copy clears past another", async () => {
    setUp([], "lane");

    // The copy at 2|1 lands on the source and waits for the one at 7|1, which
    // sits in the stretch it clears; it can't also go first.
    const entries = await copyTo("t0/l0[2|1],t0/l0[7|1]");

    expect(entries).toHaveLength(2);
    expect(madeAt()).toStrictEqual([24, 4]);
  });
});
