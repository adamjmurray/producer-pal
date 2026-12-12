// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A clip is parked a bar past everything on the track, so the copy touches
// nothing and deleting it shrinks the Set back.

import { beforeEach, describe, expect, it } from "vitest";
import { livePath, type PathLike } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  mockNonExistentObjects,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { parkingSpot } from "#src/tools/clip/envelopes/arrangement/parking-spot.ts";

/**
 * Register an arrangement clip that ends where given.
 * @param id - The clip's id
 * @param path - Where it sits
 * @param end - Where it ends, in beats
 */
function registerClipEnding(id: string, path: PathLike, end: number): void {
  registerMockObject(id, {
    path,
    type: "Clip",
    properties: { is_arrangement_clip: 1, start_time: end - 4, end_time: end },
  });
}

describe("parkingSpot", () => {
  beforeEach(() => {
    mockNonExistentObjects();
    registerMockObject("live-set", {
      path: livePath.liveSet,
      type: "Song",
      properties: { song_length: 8 },
    });
  });

  it("is a bar past the end of the Set when the track has no clips", () => {
    registerMockObject("track", {
      path: livePath.track(0),
      type: "Track",
      properties: { take_lanes: children() },
    });

    expect(parkingSpot(0, {})).toBe(12);
  });

  it("is a bar past the last clip on the main lane", () => {
    registerMockObject("track", {
      path: livePath.track(0),
      type: "Track",
      properties: {
        arrangement_clips: children("main"),
        take_lanes: children(),
      },
    });
    registerClipEnding("main", livePath.track(0).arrangementClip(0), 100);

    expect(parkingSpot(0, {})).toBe(104);
  });

  it("is a bar past the last clip on a take lane", () => {
    registerMockObject("track", {
      path: livePath.track(0),
      type: "Track",
      properties: { take_lanes: children("lane0", "lane1") },
    });
    registerMockObject("lane0", {
      path: livePath.track(0).takeLane(0),
      type: "TakeLane",
      properties: { arrangement_clips: children() },
    });
    registerMockObject("lane1", {
      path: livePath.track(0).takeLane(1),
      type: "TakeLane",
      properties: { arrangement_clips: children("late") },
    });
    registerClipEnding(
      "late",
      livePath.track(0).takeLane(1).arrangementClip(0),
      200,
    );

    expect(parkingSpot(0, {})).toBe(204);
  });
});
