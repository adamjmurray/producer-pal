// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import { SAME_TIME_EPSILON as EPS } from "#src/shared/config.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import { LaneView } from "#src/tools/shared/arrangement/helpers/arrangement-lane-view.ts";
import {
  cutPieceCount,
  rescanSplitClips,
  splitOffsetsInside,
} from "#src/tools/shared/arrangement/splitting/arrangement-splitting-rescan.ts";
import {
  resetLaneMocks,
  setMainLane,
} from "../../helpers/tests/lane-view-fixtures.ts";

const SONG = { origin: "song" } as const;
const CLIP = { origin: "clip" } as const;

/**
 * @param clips - The main lane's clips
 * @returns The ids the rescan finds as the pieces of a clip cut over 8 to 16
 */
function piecesOf8To16(clips: Parameters<typeof setMainLane>[0]): string[] {
  setMainLane(clips);

  const found = rescanSplitClips(
    new Map([["old", { trackIndex: 0, startTime: 8, endTime: 16 }]]),
    [],
    new LaneView(),
  );

  return (found.get("old") ?? []).map(({ id }) => id);
}

describe("rescanSplitClips", () => {
  beforeEach(() => {
    resetLaneMocks();
  });

  it("finds the clips that start inside the span the cut clip had", () => {
    expect(
      piecesOf8To16([
        { id: "before", start: 0, end: 8 },
        { id: "head", start: 8, end: 12 },
        { id: "tail", start: 12, end: 16 },
        { id: "after", start: 16, end: 24 },
      ]),
    ).toStrictEqual(["head", "tail"]);
  });

  it("counts a clip starting a rounding before the span, and not one starting a rounding before its end", () => {
    expect(
      piecesOf8To16([
        { id: "early", start: 8 - EPS, end: 12 },
        { id: "late", start: 16 - EPS, end: 24 },
      ]),
    ).toStrictEqual(["early"]);
  });

  it("leaves out a clip on a take lane that the track's list shows", () => {
    expect(
      piecesOf8To16([
        { id: "head", start: 8, end: 12 },
        {
          id: "taken",
          start: 12,
          end: 16,
          path: "live_set tracks 0 take_lanes 1 arrangement_clips 0",
        },
      ]),
    ).toStrictEqual(["head"]);
  });
});

describe("splitOffsetsInside", () => {
  it("reads song positions as offsets from the clip's start", () => {
    expect(splitOffsetsInside([104, 99, 112], SONG, 100, 12)).toStrictEqual([
      { index: 0, offset: 4 },
    ]);
  });

  it("takes clip-relative positions as they are", () => {
    expect(splitOffsetsInside([4, 20], CLIP, 100, 12)).toStrictEqual([
      { index: 0, offset: 4 },
    ]);
  });

  it("leaves out a point within Live's rounding of either edge", () => {
    expect(
      splitOffsetsInside(
        [EPS, 2 * EPS, 12 - 2 * EPS, 12 - EPS],
        CLIP,
        100,
        12,
      ).map(({ index }) => index),
    ).toStrictEqual([1, 2]);
  });
});

describe("cutPieceCount", () => {
  it("is one more than the points inside the clip, measured to the clip's end", () => {
    registerMockObject("clip", {
      properties: { start_time: 100, end_time: 108 },
    });

    expect(cutPieceCount(LiveAPI.from("id clip"), [4, 9], CLIP)).toBe(2);
    expect(cutPieceCount(LiveAPI.from("id clip"), [9], CLIP)).toBe(1);
  });
});
