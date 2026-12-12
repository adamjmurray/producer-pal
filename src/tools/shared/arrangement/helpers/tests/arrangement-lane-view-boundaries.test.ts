// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Where LaneView draws its lines: which clips a stretch holds, which a write
// reaches, and what a lane is called.

import { beforeEach, describe, expect, it } from "vitest";
import { SAME_TIME_EPSILON as EPS } from "#src/shared/config.ts";
import { children } from "#src/test/mocks/mock-live-api-property-helpers.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import {
  clipLane,
  insideBeats,
  laneKey,
  LaneView,
  startsAtBeats,
} from "../arrangement-lane-view.ts";
import {
  clearReads,
  MAIN,
  readOf,
  resetLaneMocks,
  setMainLane,
  setTakeLane,
  TAKE,
} from "./lane-view-fixtures.ts";

/**
 * @param view - The view to ask
 * @param start - Where the stretch begins
 * @param end - Where it ends
 * @returns The ids of the main lane's clips in the stretch
 */
function idsIn(view: LaneView, start: number, end: number): string[] {
  return view.overlapping(MAIN, start, end).map(({ id }) => id);
}

describe("LaneView boundaries", () => {
  beforeEach(() => {
    resetLaneMocks();
  });

  describe("a stretch", () => {
    it("holds a clip wholly inside it however short, even right at either edge", () => {
      setMainLane([
        { id: "atStart", start: 8, end: 8.0002 },
        { id: "atEnd", start: 15.9998, end: 16 },
      ]);

      expect(idsIn(new LaneView(), 8, 16)).toStrictEqual(["atStart", "atEnd"]);
    });

    it("leaves out a zero-length clip sitting on either edge", () => {
      setMainLane([
        { id: "onStart", start: 8, end: 8 },
        { id: "onEnd", start: 16, end: 16 },
      ]);

      expect(idsIn(new LaneView(), 8, 16)).toStrictEqual([]);
    });

    it("leaves out a clip reaching in by exactly Live's rounding, and holds one reaching in by more", () => {
      setMainLane([{ id: "before", start: -8, end: EPS }]);

      expect(idsIn(new LaneView(), 0, 8)).toStrictEqual(["before"]);

      setMainLane([{ id: "after", start: -EPS, end: 8 }]);

      expect(idsIn(new LaneView(), -8, 0)).toStrictEqual(["after"]);
    });
  });

  describe("a stretch shorter than Live's rounding", () => {
    // Stretch 8 to 8.0005. The rounding allowance is wider than the stretch, so
    // a clip is out only when what it shares with it is within that allowance
    // at one end and it doesn't start before / end after the stretch.
    it.each([
      ["a clip ending just past it", 4, 8.0008, true],
      ["a clip ending where it ends", 4, 8.0005, false],
      ["a clip starting just before it", 7.9996, 12, true],
      ["a clip starting where it starts", 8, 8.0008, false],
    ])("%s", (_name, start, end, held) => {
      setMainLane([{ id: "clip", start, end }]);

      expect(idsIn(new LaneView(), 8, 8.0005)).toStrictEqual(
        held ? ["clip"] : [],
      );
    });
  });

  describe("a position", () => {
    it("is where a clip starts only within Live's rounding", () => {
      expect(startsAtBeats(0, EPS / 2)).toBe(true);
      expect(startsAtBeats(0, EPS)).toBe(false);
    });

    it("is inside a clip after its start and a rounding before its end", () => {
      expect(insideBeats(4, 8, 6)).toBe(true);
      expect(insideBeats(4, 8, 4)).toBe(false);
      expect(insideBeats(4, 8, 8 - EPS)).toBe(false);
    });

    it("is covered by no clip ending a rounding after it", () => {
      setMainLane([{ id: "a", start: 0, end: 8 }]);

      expect(new LaneView().covering(MAIN, 8 - EPS)).toBeUndefined();
      expect(new LaneView().covering(MAIN, 8 - 2 * EPS)?.id).toBe("a");
    });
  });

  describe("a write's reach", () => {
    it.each([
      ["leaves alone a clip it touches by exactly Live's rounding", EPS, []],
      [
        "reads again a clip it reaches into by more than that",
        2 * EPS,
        ["before", "after"],
      ],
    ])("%s, at either end", (_name, reachedBy, reread) => {
      setMainLane([
        { id: "before", start: 10 - reachedBy, end: 20 },
        { id: "after", start: 20, end: 30 + reachedBy },
      ]);

      const view = new LaneView();

      view.clips(MAIN);
      view.wrote(MAIN, { start: 0, end: 10 });
      view.wrote(MAIN, { start: 30, end: 40 });
      clearReads();
      view.clips(MAIN);

      expect(readOf(["before", "after"])).toStrictEqual(reread);
    });

    it("never reads a clip that is gone, even under a reported stretch", () => {
      const track = setMainLane([
        { id: "a", start: 0, end: 8 },
        { id: "b", start: 8, end: 16 },
      ]);
      const view = new LaneView();

      view.clips(MAIN);
      track.properties.arrangement_clips = children("a");
      view.wrote(MAIN, { start: 8, end: 16 });
      clearReads();

      expect(view.clips(MAIN).map(({ id }) => id)).toStrictEqual(["a"]);
      expect(readOf(["a", "b"])).toStrictEqual([]);
    });
  });

  describe("naming a lane", () => {
    it("keys the main lane by its track and a take lane by its track and lane", () => {
      expect(laneKey(MAIN)).toBe("0");
      expect(laneKey(TAKE)).toBe("0/1");
    });

    it("keeps two take lanes of one track apart", () => {
      setTakeLane([{ id: "one", start: 0, end: 8 }]);
      registerMockObject("lane_2", {
        path: "live_set tracks 0 take_lanes 2",
        properties: { arrangement_clips: children("two") },
      });
      registerMockObject("two", {
        path: "live_set tracks 0 take_lanes 2 arrangement_clips 0",
        properties: { start_time: 4, end_time: 12 },
      });

      const view = new LaneView();
      const second = {
        kind: "take-lane",
        trackIndex: 0,
        laneIndex: 2,
      } as const;

      expect(view.clips(TAKE).map(({ id }) => id)).toStrictEqual(["one"]);
      expect(view.clips(second).map(({ id }) => id)).toStrictEqual(["two"]);
    });

    it("has no lane for a clip with no track, whatever its path says", () => {
      expect(
        clipLane({
          path: "live_set tracks 2 arrangement_clips 4",
          trackIndex: null,
        } as unknown as LiveAPI),
      ).toBeNull();
    });
  });
});
