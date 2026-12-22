// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api-property-helpers.ts";
import {
  mockNonExistentObjects,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { listTrackClips } from "../track-clips-listing.ts";

describe("listTrackClips", () => {
  it("lists a session clip by its slot and skips a slot whose clip isn't there", () => {
    mockNonExistentObjects();
    registerMockObject("track", {
      path: livePath.track(1),
      type: "Track",
      properties: {
        clip_slots: children("slot-0", "slot-1", "slot-2"),
        take_lanes: children(),
        arrangement_clips: children(),
      },
    });
    registerMockObject("slot-0", {
      path: livePath.track(1).clipSlot(0),
      properties: { has_clip: 1 },
    });
    registerMockObject("clip-0", {
      path: livePath.track(1).clipSlot(0).clip(),
    });
    // Live says this slot holds a clip, but it can't be reached.
    registerMockObject("slot-1", {
      path: livePath.track(1).clipSlot(1),
      properties: { has_clip: 1 },
    });
    registerMockObject("slot-2", {
      path: livePath.track(1).clipSlot(2),
      properties: { has_clip: 0 },
    });
    // The slot says it's empty, so the clip at its path isn't looked at.
    registerMockObject("clip-2", {
      path: livePath.track(1).clipSlot(2).clip(),
    });

    expect(
      listTrackClips(LiveAPI.from(livePath.track(1))).map(
        ({ path, clip }) => `${path} ${clip.id}`,
      ),
    ).toStrictEqual(["t1/s0 clip-0"]);
  });

  it("lists nothing for a track that is neither regular nor return", () => {
    registerMockObject("master", {
      path: livePath.masterTrack(),
      type: "Track",
      properties: {
        clip_slots: children("slot-0"),
        take_lanes: children(),
        arrangement_clips: children("arr-0"),
      },
    });
    registerMockObject("slot-0", {
      path: "live_set master_track clip_slots 0",
      properties: { has_clip: 1 },
    });
    registerMockObject("arr-0", {
      path: "live_set master_track arrangement_clips 0",
      properties: { start_time: 0 },
    });

    expect(listTrackClips(LiveAPI.from(livePath.masterTrack()))).toStrictEqual(
      [],
    );
  });

  /**
   * Register the song and track 1, holding these arrangement clips and no slots.
   * @param arrangementClips - The names of the clips the track lists
   * @returns The song's mock
   */
  function registerSongAndTrack(
    ...arrangementClips: string[]
  ): ReturnType<typeof registerMockObject> {
    const liveSet = registerMockObject("live-set", {
      path: livePath.liveSet,
      properties: { signature_numerator: 4, signature_denominator: 4 },
    });

    registerMockObject("track", {
      path: livePath.track(1),
      type: "Track",
      properties: {
        clip_slots: children(),
        take_lanes: children(),
        arrangement_clips: children(...arrangementClips),
      },
    });

    return liveSet;
  }

  it("skips an arrangement clip that isn't there, and reads the song's meter only for one that is", () => {
    mockNonExistentObjects();

    const liveSet = registerSongAndTrack("arr-0", "arr-1");

    registerMockObject("arr-1", {
      path: livePath.track(1).arrangementClip(1),
      properties: { start_time: 16 },
    });
    // Live lists arr-0, but nothing is there.
    const listed = listTrackClips(LiveAPI.from(livePath.track(1)));

    expect(listed.map(({ path, clip }) => `${path} ${clip.id}`)).toStrictEqual([
      "t1[5|1] arr-1",
    ]);
    expect(liveSet.get).toHaveBeenCalledWith("signature_numerator");
  });

  it("doesn't read the song's meter for a track with no arrangement clips", () => {
    const liveSet = registerSongAndTrack();

    expect(listTrackClips(LiveAPI.from(livePath.track(1)))).toStrictEqual([]);
    expect(liveSet.get).not.toHaveBeenCalled();
  });
});
