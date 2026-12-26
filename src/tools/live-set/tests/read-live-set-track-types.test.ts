// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { children } from "#src/test/mocks/mock-live-api.ts";
import { createSimpleRoutingMock } from "#src/test/mocks/routing-test-helpers.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { LIVE_API_DEVICE_TYPE_INSTRUMENT } from "#src/tools/constants.ts";
import { readLiveSet } from "#src/tools/live-set/read-live-set.ts";
import {
  masterTrackMockObject,
  returnTrackMockObjects,
  setupLiveSetPathMappedMocks,
} from "./read-live-set-path-mapped-test-helpers.ts";

/** The one regular track and two return tracks these cases read. */
const TRACK_AND_RETURN_IDS = {
  [String(livePath.track(0))]: "track1",
  [String(livePath.returnTrack(0))]: "return1",
  [String(livePath.returnTrack(1))]: "return2",
};

const TRACK_TYPES_LIVE_SET = {
  name: "Track Types Test Set",
  tracks: children("track1"),
  return_tracks: children("return1", "return2"),
  scenes: [],
};

describe("readLiveSet - track types", () => {
  it("conditionally includes return tracks and master track", () => {
    setupLiveSetPathMappedMocks({
      liveSetId: "live_set_id",
      pathIdMap: {
        ...TRACK_AND_RETURN_IDS,
        [String(livePath.masterTrack())]: "master1",
      },
      objects: {
        LiveSet: TRACK_TYPES_LIVE_SET,
        [String(livePath.track(0))]: {
          has_midi_input: 1,
          name: "Regular Track",
          clip_slots: children(),
          arrangement_clips: children(),
          devices: [],
        },
        [String(livePath.returnTrack(0))]: {
          has_midi_input: 0,
          name: "Return A",
          clip_slots: children(),
          arrangement_clips: children(),
          devices: [],
        },
        [String(livePath.returnTrack(1))]: {
          has_midi_input: 0,
          name: "Return B",
          clip_slots: children(),
          arrangement_clips: children(),
          devices: [],
        },
        ...masterTrackMockObject({
          clip_slots: children(),
          arrangement_clips: children(),
        }),
      },
    });

    // Test with tracks included
    const resultAll = readLiveSet({
      include: ["tracks"],
    });

    // Neither holds arrangement clips, so neither reports a count of them.
    expect(resultAll.mainTrack).not.toHaveProperty("arrangementClipCount");
    expect(resultAll.returnTracks).toStrictEqual([
      expect.not.objectContaining({ arrangementClipCount: expect.anything() }),
      expect.not.objectContaining({ arrangementClipCount: expect.anything() }),
    ]);

    expect(resultAll).toStrictEqual(
      expect.objectContaining({
        tracks: [
          expect.objectContaining({
            id: "track1",
            name: "Regular Track",
            type: "midi",
          }),
        ],
        returnTracks: [
          expect.objectContaining({
            id: "return1",
            name: "Return A",
            path: "rt0",
          }),
          expect.objectContaining({
            id: "return2",
            name: "Return B",
            path: "rt1",
          }),
        ],
        mainTrack: expect.objectContaining({
          id: "master1",
          name: "Master",
        }),
      }),
    );
  });

  it("returns counts when tracks not included", () => {
    setupLiveSetPathMappedMocks({
      liveSetId: "live_set_id",
      pathIdMap: TRACK_AND_RETURN_IDS,
      objects: {
        LiveSet: TRACK_TYPES_LIVE_SET,
        ...returnTrackMockObjects(),
      },
    });

    // Default: all counts, no arrays
    const resultDefault = readLiveSet();

    expect(resultDefault.regularTrackCount).toBe(1);
    expect(resultDefault.returnTrackCount).toBe(2);
    expect(resultDefault.tracks).toBeUndefined();
    expect(resultDefault.returnTracks).toBeUndefined();
    expect(resultDefault.mainTrack).toBeUndefined();
  });

  it("includes all available options when '*' is used", () => {
    setupLiveSetPathMappedMocks({
      liveSetId: "live_set_id",
      pathIdMap: {
        [String(livePath.track(0))]: "track1",
        [String(livePath.returnTrack(0))]: "return1",
        [String(livePath.masterTrack())]: "master1",
        [livePath.scene(0)]: "scene1",
        [String(livePath.track(0).device(0))]: "synth1",
      },
      objects: {
        LiveSet: {
          name: "Wildcard Test Set",
          record_mode: 1,
          tracks: children("track1"),
          return_tracks: children("return1"),
          scenes: children("scene1"),
          cue_points: [],
        },
        [String(livePath.track(0))]: {
          has_midi_input: 1,
          name: "Test Track",
          clip_slots: children(),
          arrangement_clips: children(),
          devices: children("synth1"),
          ...createSimpleRoutingMock(),
        },
        [String(livePath.returnTrack(0))]: {
          has_midi_input: 0,
          name: "Return A",
          arrangement_clips: children(),
          devices: [],
        },
        ...masterTrackMockObject({ arrangement_clips: children() }),
        [livePath.scene(0)]: {
          name: "Scene 1",
          is_empty: 0,
          tempo_enabled: 0,
          time_signature_enabled: 0,
          is_triggered: 0,
          color: 16777215,
        },
        synth1: {
          name: "Analog",
          class_name: "UltraAnalog",
          class_display_name: "Analog",
          type: LIVE_API_DEVICE_TYPE_INSTRUMENT,
          is_active: 1,
          can_have_chains: 0,
          can_have_drum_pads: 0,
        },
      },
    });

    // Test with '*' - should include everything
    const resultWildcard = readLiveSet({
      include: ["*"],
    });

    // Test explicit list - should produce identical result
    const resultExplicit = readLiveSet({
      include: [
        "scenes",
        "routings",
        "tracks",
        "color",
        "locators",
        "mixer",
        "recording",
      ],
    });

    // Results should be identical
    expect(resultWildcard).toStrictEqual(resultExplicit);

    // Verify key properties are included
    expect(resultWildcard).toStrictEqual(
      expect.objectContaining({
        tracks: expect.any(Array),
        returnTracks: expect.any(Array),
        mainTrack: expect.any(Object),
        scenes: expect.any(Array),
      }),
    );

    // Verify track has routing and color from propagation
    const tracks = resultWildcard.tracks as unknown[];

    expect(tracks[0]).toStrictEqual(
      expect.objectContaining({
        instrument: "Analog",
        inputRoutingChannel: expect.any(Object),
        color: expect.any(String),
        sessionClipCount: expect.any(Number),
        arrangementClipCount: expect.any(Number),
      }),
    );
  });
});
