// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  type RegisteredMockObject,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { emitWarning } from "#src/shared/max/v8-max-console.ts";
import { MAX_AUTO_CREATED_TRACKS } from "#src/tools/constants.ts";
import { registerCreateTrackLiveSet } from "./create-track-test-helpers.ts";
import { createTrack } from "../create-track.ts";

vi.mock(import("#src/shared/max/v8-max-console.ts"), () => ({
  maxLog: vi.fn(),
  emitWarning: vi.fn(),
}));

describe("createTrack", () => {
  let liveSet: RegisteredMockObject;
  let returnTrackCounter = 0;

  beforeEach(() => {
    returnTrackCounter = 0;
    liveSet = registerCreateTrackLiveSet(() => [
      "id",
      `return_track_${returnTrackCounter++}`,
    ]);
  });

  it("should create a single MIDI track at the specified index", () => {
    const track = registerMockObject("midi_track_1", {});

    const result = createTrack({
      trackIndex: 1,
      name: "New MIDI Track",
      color: "#FF3636",
    });

    expect(liveSet.call).toHaveBeenCalledWith("create_midi_track", 1);
    expect(track.set).toHaveBeenCalledWith("name", "New MIDI Track");
    expect(track.set).toHaveBeenCalledWith("color", 16725558);
    expect(result).toStrictEqual({
      id: "midi_track_1",
      path: "t1",
    });
  });

  it("should stringify the numeric id Live returns from create_midi_track", () => {
    // Live 12.4.3 returns ["id", 36] — the second element is a number, not the
    // string the mocks above use. Every other tool reports `api.id`, which is
    // always a string, so create-track must not hand back a number.
    registerMockObject("liveSet", {
      path: livePath.liveSet,
      properties: { tracks: children("existing1", "existing2") },
      methods: { create_midi_track: () => ["id", 36] },
    });
    registerMockObject("36", {});

    const result = createTrack({ trackIndex: 0 });

    expect(result).toStrictEqual({ id: "36", path: "t0" });
  });

  it("should create a single audio track when type is audio", () => {
    const track = registerMockObject("audio_track_0", {});

    const result = createTrack({
      trackIndex: 0,
      type: "audio",
      name: "New Audio Track",
    });

    expect(liveSet.call).toHaveBeenCalledWith("create_audio_track", 0);
    expect(track.set).toHaveBeenCalledWith("name", "New Audio Track");
    expect(result).toStrictEqual({
      id: "audio_track_0",
      path: "t0",
    });
  });

  it("should create multiple tracks with auto-incrementing names", () => {
    const track2 = registerMockObject("midi_track_2", {});
    const track3 = registerMockObject("midi_track_3", {});
    const track4 = registerMockObject("midi_track_4", {});

    const result = createTrack({
      trackIndex: 2,
      count: 3,
      name: "Drum",
      color: "#1AFF2F",
    });

    expect(liveSet.call).toHaveBeenNthCalledWith(1, "create_midi_track", 2);
    expect(liveSet.call).toHaveBeenNthCalledWith(2, "create_midi_track", 3);
    expect(liveSet.call).toHaveBeenNthCalledWith(3, "create_midi_track", 4);

    expect(track2.set).toHaveBeenCalledWith("name", "Drum");
    expect(track3.set).toHaveBeenCalledWith("name", "Drum");
    expect(track4.set).toHaveBeenCalledWith("name", "Drum");

    expect(result).toStrictEqual([
      {
        id: "midi_track_2",
        path: "t2",
      },
      {
        id: "midi_track_3",
        path: "t3",
      },
      {
        id: "midi_track_4",
        path: "t4",
      },
    ]);
  });

  it("should create tracks without setting properties when not provided", () => {
    const track = registerMockObject("midi_track_0", {});

    const result = createTrack({ trackIndex: 0 });

    expect(liveSet.call).toHaveBeenCalledWith("create_midi_track", 0);
    expect(track.set).not.toHaveBeenCalled();
    expect(result).toStrictEqual({
      id: "midi_track_0",
      path: "t0",
    });
  });

  it("should create tracks with mute, solo, and arm states", () => {
    // A new regular track can be armed; the switches check before they write.
    const track = registerMockObject("midi_track_0", {
      properties: { can_be_armed: 1 },
    });

    const result = createTrack({
      trackIndex: 0,
      name: "Armed Track",
      mute: true,
      solo: false,
      arm: true,
    });

    expect(track.set).toHaveBeenCalledWith("name", "Armed Track");
    expect(track.set).toHaveBeenCalledWith("mute", true);
    expect(track.set).toHaveBeenCalledWith("solo", false);
    expect(track.set).toHaveBeenCalledWith("arm", true);
    expect(result).toStrictEqual({
      id: "midi_track_0",
      path: "t0",
    });
  });

  it("should handle boolean false values correctly", () => {
    const track = registerMockObject("midi_track_0", {
      properties: { can_be_armed: 1 },
    });

    const result = createTrack({
      trackIndex: 0,
      mute: false,
      solo: false,
      arm: false,
    });

    expect(track.set).toHaveBeenCalledWith("mute", false);
    expect(track.set).toHaveBeenCalledWith("solo", false);
    expect(track.set).toHaveBeenCalledWith("arm", false);
    expect(result).toStrictEqual({
      id: "midi_track_0",
      path: "t0",
    });
  });

  it("should append track to end when trackIndex is omitted", () => {
    const track = registerMockObject("midi_track_-1", {});

    const result = createTrack({ name: "Appended Track" });

    expect(liveSet.call).toHaveBeenCalledWith("create_midi_track", -1);
    expect(track.set).toHaveBeenCalledWith("name", "Appended Track");
    // The result path reflects the actual position (count of existing tracks)
    expect(result).toStrictEqual({
      id: "midi_track_-1",
      path: "t2",
    });
  });

  it("should append track to end when trackIndex is -1", () => {
    registerMockObject("midi_track_-1", {});

    const result = createTrack({ trackIndex: -1, name: "Appended Track" });

    expect(liveSet.call).toHaveBeenCalledWith("create_midi_track", -1);
    expect((result as { path: string }).path).toBe("t2"); // existing tracks count
  });

  it("should throw error when count is less than 1", () => {
    expect(() => createTrack({ trackIndex: 0, count: 0 })).toThrow(
      "count must be at least 1",
    );
    expect(() => createTrack({ trackIndex: 0, count: -1 })).toThrow(
      "count must be at least 1",
    );
  });

  // Note: type validation is now handled by Zod schema

  it("should insert past the cap's index in a Set that already has more tracks", () => {
    // The cap limits how many tracks one call makes, not where they go.
    const existing = Array.from(
      { length: MAX_AUTO_CREATED_TRACKS + 8 },
      (_, i) => `existing${i}`,
    );

    registerMockObject("liveSet", {
      path: livePath.liveSet,
      properties: { tracks: children(...existing) },
      methods: {
        create_midi_track: (index: unknown) => [
          "id",
          `midi_track_${String(index)}`,
        ],
      },
    });
    registerMockObject("midi_track_99", {});
    registerMockObject("midi_track_100", {});
    registerMockObject("midi_track_104", {});

    expect(createTrack({ path: "t104" })).toStrictEqual({
      id: "midi_track_104",
      path: "t104",
    });
    // A call that starts below the cap's index and runs past it.
    expect(createTrack({ trackIndex: 99, count: 2 })).toStrictEqual([
      { id: "midi_track_99", path: "t99" },
      { id: "midi_track_100", path: "t100" },
    ]);
  });

  it("should create at the end for an index past both the cap and a small Set", () => {
    // An index past the end is clamped to it, however far past the cap it is.
    registerMockObject("midi_track_2", {});

    expect(createTrack({ path: "t9999" })).toStrictEqual({
      id: "midi_track_2",
      path: "t2",
    });
    expect(liveSet.call).toHaveBeenCalledWith("create_midi_track", 2);
  });

  it("should cap an append (default-index) count, not just inserts", () => {
    // Regression (#10): a huge append count created tracks unbounded.
    expect(() => createTrack({ count: MAX_AUTO_CREATED_TRACKS + 1 })).toThrow(
      /exceeds the maximum allowed/,
    );
  });

  it("should cap a return-track count", () => {
    expect(() =>
      createTrack({ type: "return", count: MAX_AUTO_CREATED_TRACKS + 1 }),
    ).toThrow(/exceeds the maximum allowed/);
  });

  it("should allow creating exactly the maximum number of tracks", () => {
    // Boundary: count === MAX is allowed (the cap is strictly greater-than).
    registerMockObject("midi_track_-1", {});

    const result = createTrack({ count: MAX_AUTO_CREATED_TRACKS });

    expect(result).toHaveLength(MAX_AUTO_CREATED_TRACKS);
  });

  it("should keep appending at -1 for a multi-track append", () => {
    registerMockObject("midi_track_-1", {});

    const result = createTrack({ count: 2 });

    // Append keeps calling with -1; currentIndex is NOT incremented (only
    // explicit-index inserts shift right as earlier tracks are added).
    expect(liveSet.call).toHaveBeenNthCalledWith(1, "create_midi_track", -1);
    expect(liveSet.call).toHaveBeenNthCalledWith(2, "create_midi_track", -1);
    // Result indices reflect final positions after the 2 existing tracks.
    expect(result).toStrictEqual([
      { id: "midi_track_-1", path: "t2" },
      { id: "midi_track_-1", path: "t3" },
    ]);
  });

  it("should handle single track name without incrementing", () => {
    const track = registerMockObject("midi_track_0", {});

    const result = createTrack({
      trackIndex: 0,
      count: 1,
      name: "Solo Track",
    });

    expect(track.set).toHaveBeenCalledWith("name", "Solo Track");
    expect(result).toStrictEqual({
      id: "midi_track_0",
      path: "t0",
    });
  });

  it("should create tracks of mixed types", () => {
    registerMockObject("audio_track_0", {});
    registerMockObject("midi_track_1", {});

    createTrack({ trackIndex: 0, type: "audio" });
    expect(liveSet.call).toHaveBeenCalledWith("create_audio_track", 0);

    createTrack({ trackIndex: 1, type: "midi" });
    expect(liveSet.call).toHaveBeenCalledWith("create_midi_track", 1);
  });

  it("should return single object for count=1 and array for count>1", () => {
    registerMockObject("midi_track_0", {});
    registerMockObject("midi_track_1", {});
    registerMockObject("midi_track_2", {});

    const singleResult = createTrack({
      trackIndex: 0,
      count: 1,
      name: "Single",
    });
    const arrayResult = createTrack({
      trackIndex: 1,
      count: 2,
      name: "Multiple",
    });

    expect(singleResult).toStrictEqual({
      id: "midi_track_0",
      path: "t0",
    });

    expect(Array.isArray(arrayResult)).toBe(true);
    const results = arrayResult as Array<{ id: string; path: string }>;

    expect(results).toHaveLength(2);
    expect(results[0]).toStrictEqual({
      id: "midi_track_1",
      path: "t1",
    });
    expect(results[1]).toStrictEqual({
      id: "midi_track_2",
      path: "t2",
    });
  });

  describe("return tracks", () => {
    it("should create a single return track", () => {
      const track = registerMockObject("return_track_0", {});

      const result = createTrack({ type: "return", name: "New Return" });

      expect(liveSet.call).toHaveBeenCalledWith("create_return_track");
      expect(track.set).toHaveBeenCalledWith("name", "New Return");
      // The path reflects position (2 existing return tracks)
      expect(result).toStrictEqual({ id: "return_track_0", path: "rt2" });
    });

    it("should create multiple return tracks", () => {
      registerMockObject("return_track_0", {});
      registerMockObject("return_track_1", {});

      const result = createTrack({ type: "return", count: 2, name: "FX" });

      expect(liveSet.call).toHaveBeenCalledTimes(2);
      expect(liveSet.call).toHaveBeenNthCalledWith(1, "create_return_track");
      expect(liveSet.call).toHaveBeenNthCalledWith(2, "create_return_track");

      expect(result).toStrictEqual([
        { id: "return_track_0", path: "rt2" },
        { id: "return_track_1", path: "rt3" },
      ]);
    });

    it("should create return track with color", () => {
      const track = registerMockObject("return_track_0", {});

      createTrack({ type: "return", name: "Reverb", color: "#1A2F96" });

      expect(track.set).toHaveBeenCalledWith("color", 1716118);
    });

    // The trackIndex and type deprecations both already say to use "rt+", so a
    // third warning about the ignored index only repeats them.
    it("warns once for a return track sent with a trackIndex", () => {
      registerMockObject("return_track_0", {});

      const result = createTrack({
        type: "return",
        trackIndex: 5,
        name: "Ignored Index",
      });

      expect(emitWarning).toHaveBeenCalledExactlyOnceWith(
        'type "return" is deprecated and will be removed; use path "rt+" instead',
      );
      // Should still create the track
      expect(liveSet.call).toHaveBeenCalledWith("create_return_track");
      // The ignored trackIndex must NOT leak into the result path: a return
      // track is always appended, so its index is the existing return count
      // (2), never the passed-in 5.
      expect(result).toStrictEqual({ id: "return_track_0", path: "rt2" });
    });

    it("strips the slot letter Live will put back on the new track", () => {
      const track = registerMockObject("return_track_0", {
        path: livePath.returnTrack(2),
      });

      const result = createTrack({ path: "rt+", name: "C-Delay" });

      expect(track.set).toHaveBeenCalledWith("name", "Delay");
      expect(result).toStrictEqual({ id: "return_track_0", path: "rt2" });
    });

    it("reports the name Live lands on when it prefixes the letter", () => {
      const track = registerMockObject("return_track_0", {
        path: livePath.returnTrack(2),
      });

      const result = createTrack({ path: "rt+", name: "Delay" });

      expect(track.set).toHaveBeenCalledWith("name", "Delay");
      expect(result).toStrictEqual({
        id: "return_track_0",
        path: "rt2",
        name: "C-Delay",
        detail: "Live prefixes a return track's name with its send letter",
      });
    });

    it("keeps another return's letter, and says the name doubled it", () => {
      const track = registerMockObject("return_track_0", {
        path: livePath.returnTrack(2),
      });

      const result = createTrack({ path: "rt+", name: "B-Side" });

      expect(track.set).toHaveBeenCalledWith("name", "B-Side");
      expect(result).toStrictEqual({
        id: "return_track_0",
        path: "rt2",
        name: "C-B-Side",
        detail: "Live prefixes a return track's name with its send letter",
      });
    });

    it("should index a return track by the return-track count, not the total track count", () => {
      // Regression guard: the default mock happens to have equal regular and
      // return track counts, which masks whether the index is derived from
      // return_tracks (correct) or tracks (wrong). Use asymmetric counts.
      registerMockObject("liveSet", {
        path: livePath.liveSet,
        properties: {
          tracks: children("r1", "r2", "r3"), // 3 regular tracks
          return_tracks: children("returnA", "returnB"), // 2 return tracks
        },
        methods: {
          create_return_track: () => ["id", "return_track_0"],
        },
      });
      registerMockObject("return_track_0", {});

      const result = createTrack({ type: "return", name: "New Return" });

      // 2 existing return tracks → index 2 (NOT 3, the regular-track count).
      expect(result).toStrictEqual({ id: "return_track_0", path: "rt2" });
    });
  });

  describe("comma-separated names", () => {
    it("should use comma-separated names for each track when count matches", () => {
      const tracks = registerTrackMocks(3);

      const result = createTrack({
        trackIndex: 0,
        count: 3,
        name: "kick,snare,hat",
      });

      expectTrackNames(tracks, ["kick", "snare", "hat"]);
      expect(result).toHaveLength(3);
    });

    // create-track used to warn and build what it could, where the update
    // tools threw for the same mistake.
    it("refuses a name list that doesn't match count", () => {
      registerTrackMocks(4);

      expect(() =>
        createTrack({ trackIndex: 0, count: 4, name: "kick,snare,hat" }),
      ).toThrow("count names 4 tracks but name names 3 entries");

      registerTrackMocks(2);

      expect(() =>
        createTrack({ trackIndex: 0, count: 2, name: "kick,snare,hat" }),
      ).toThrow("count names 2 tracks but name names 3 entries");
    });

    it("should preserve commas in name when count is 1", () => {
      const track = registerMockObject("midi_track_0", {});

      const result = createTrack({
        trackIndex: 0,
        count: 1,
        name: "kick,snare",
      });

      expect(track.set).toHaveBeenCalledWith("name", "kick,snare");
      expect(result).toStrictEqual({
        id: "midi_track_0",
        path: "t0",
      });
    });

    it("should trim whitespace around comma-separated names", () => {
      const tracks = registerTrackMocks(3);

      createTrack({
        trackIndex: 0,
        count: 3,
        name: " kick , snare , hat ",
      });

      expectTrackNames(tracks, ["kick", "snare", "hat"]);
    });
  });

  describe("color", () => {
    it("reports the palette color Live snapped to on the track's entry", () => {
      const track = registerMockObject("midi_track_1", {});

      track.get.mockImplementation((prop: string) =>
        prop === "color" ? [16725558] : [0],
      );

      expect(createTrack({ trackIndex: 1, color: "#FF0000" })).toStrictEqual({
        id: "midi_track_1",
        path: "t1",
        color: "#FF3636",
        detail: "color #FF0000 is not in Live's palette; landed as #FF3636",
      });
    });

    it("says nothing when the color lands as asked", () => {
      const track = registerMockObject("midi_track_1", {});

      track.get.mockImplementation((prop: string) =>
        prop === "color" ? [16711680] : [0],
      );

      expect(createTrack({ trackIndex: 1, color: "#FF0000" })).toStrictEqual({
        id: "midi_track_1",
        path: "t1",
      });
    });
  });

  describe("comma-separated colors", () => {
    it("refuses a color list that doesn't match count", () => {
      registerTrackMocks(4);

      expect(() =>
        createTrack({
          trackIndex: 0,
          count: 4,
          name: "Track",
          color: "#FF3636,#1AFF2F",
        }),
      ).toThrow("count names 4 tracks but color names 2 entries");
    });

    it("should use colors in order when count matches", () => {
      const tracks = registerTrackMocks(3);

      createTrack({
        trackIndex: 0,
        count: 3,
        name: "Track",
        color: "#FF3636,#1AFF2F,#1A2F96",
      });

      expectTrackColors(tracks, [
        16725558, // #FF3636 -> #FF3636
        1769263, // #1AFF2F -> #1AFF2F
        1716118, // #1A2F96 -> #1A2F96
      ]);
    });

    it("should throw error when count is 1 and color contains commas", () => {
      // When count=1, commas are not parsed, so the whole string is checked as
      // one color and fails the #RRGGBB format.
      expect(() =>
        createTrack({
          trackIndex: 0,
          count: 1,
          name: "Track",
          color: "#FF3636,#1AFF2F",
        }),
      ).toThrow('invalid color "#FF3636,#1AFF2F" - expected "#RRGGBB"');
    });

    it("should trim whitespace around comma-separated colors", () => {
      const tracks = registerTrackMocks(2);

      createTrack({
        trackIndex: 0,
        count: 2,
        name: "Track",
        color: " #FF3636 , #1AFF2F ",
      });

      expectTrackColors(tracks, [
        16725558, // #FF3636 -> #FF3636
        1769263, // #1AFF2F -> #1AFF2F
      ]);
    });
  });
});

/**
 * Register N empty midi track mocks (midi_track_0 through midi_track_N-1).
 * @param count - Number of track mocks to register
 * @returns Array of registered mock objects
 */
function registerTrackMocks(count: number): RegisteredMockObject[] {
  return Array.from({ length: count }, (_, i) =>
    registerMockObject(`midi_track_${i}`, {}),
  );
}

/**
 * Assert each track had its name set to the expected value, in creation order.
 * @param tracks - Registered track mocks, in creation order
 * @param expectedNames - Expected name per track, positionally matched
 */
function expectTrackNames(
  tracks: RegisteredMockObject[],
  expectedNames: string[],
): void {
  for (const [i, expectedName] of expectedNames.entries()) {
    expect(tracks[i]!.set).toHaveBeenCalledWith("name", expectedName);
  }
}

/**
 * Assert each track had its color set to the expected value, in creation order.
 * @param tracks - Registered track mocks, in creation order
 * @param expectedColors - Expected numeric color per track, positionally matched
 */
function expectTrackColors(
  tracks: RegisteredMockObject[],
  expectedColors: number[],
): void {
  for (const [i, expectedColor] of expectedColors.entries()) {
    expect(tracks[i]!.set).toHaveBeenCalledWith("color", expectedColor);
  }
}
