// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  envelopeSlotOf,
  isOnTrack,
} from "#src/tools/clip/envelopes/envelope-track.ts";

/**
 * A stand-in for a clip, with only the places it reports.
 * @param places - What the clip reports
 * @returns The clip
 */
function clipAt(places: Record<string, number | null>): LiveAPI {
  return places as unknown as LiveAPI;
}

describe("envelopeSlotOf", () => {
  it("places a clip in a return track's slot", () => {
    expect(
      envelopeSlotOf(clipAt({ returnTrackIndex: 1, returnClipSlotIndex: 2 })),
    ).toStrictEqual({ track: { kind: "return", index: 1 }, slot: 2 });
  });

  it("places a clip in a regular track's slot", () => {
    expect(
      envelopeSlotOf(
        clipAt({
          returnTrackIndex: null,
          returnClipSlotIndex: null,
          trackIndex: 3,
          clipSlotIndex: 4,
        }),
      ),
    ).toStrictEqual({ track: { kind: "regular", index: 3 }, slot: 4 });
  });

  it.each([
    ["a return track index with no slot", 1, null],
    ["a slot with no return track index", null, 2],
  ])("takes a clip with %s for a regular track's", (_label, track, slot) => {
    expect(
      envelopeSlotOf(
        clipAt({
          returnTrackIndex: track,
          returnClipSlotIndex: slot,
          trackIndex: 3,
          clipSlotIndex: 4,
        }),
      ),
    ).toStrictEqual({ track: { kind: "regular", index: 3 }, slot: 4 });
  });

  it.each([
    ["no track", null, 4],
    ["no slot", 3, null],
  ])("places a clip with %s nowhere", (_label, trackIndex, clipSlotIndex) => {
    expect(envelopeSlotOf(clipAt({ trackIndex, clipSlotIndex }))).toBeNull();
  });
});

describe("isOnTrack", () => {
  const object = (category: string, trackIndex: number, returnIndex: number) =>
    ({
      category,
      trackIndex,
      returnTrackIndex: returnIndex,
    }) as unknown as LiveAPI;

  it("is true for an object on that regular or return track", () => {
    expect(
      isOnTrack(object("regular", 2, -1), { kind: "regular", index: 2 }),
    ).toBe(true);
    expect(
      isOnTrack(object("return", -1, 2), { kind: "return", index: 2 }),
    ).toBe(true);
  });

  it("is false for another track of the same kind", () => {
    expect(
      isOnTrack(object("regular", 3, -1), { kind: "regular", index: 2 }),
    ).toBe(false);
  });

  it("is false for a track of another kind with the same index", () => {
    expect(
      isOnTrack(object("return", 2, 2), { kind: "regular", index: 2 }),
    ).toBe(false);
    expect(
      isOnTrack(object("regular", 2, 2), { kind: "return", index: 2 }),
    ).toBe(false);
  });
});
