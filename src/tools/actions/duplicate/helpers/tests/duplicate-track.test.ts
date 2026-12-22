// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { ignoresWritesTo } from "#src/test/mocks/mock-registry.ts";
import {
  children,
  expectDeleteDeviceCalls,
  type RegisteredMockObject,
  registerDuplicatedTrackSlots,
  registerLiveSetWithThreeTracks,
  registerMockObject,
  registerPendingMockObject,
} from "../duplicate-test-helpers.ts";
import {
  duplicateTrackCopy,
  routeTrackCopy,
  type TrackCopyEntry,
} from "../sources/duplicate-track.ts";
import { capturedWarnings } from "#src/shared/max/v8-warning-capture.ts";
import { getHostTrackIndex } from "#src/tools/shared/arrangement/tracks/get-host-track-index.ts";

// The host is elsewhere unless a case says otherwise.
vi.mock(
  import("#src/tools/shared/arrangement/tracks/get-host-track-index.ts"),
  () => ({
    getHostTrackIndex: vi.fn(() => null),
  }),
);

/**
 * One copy of a track, taking the positional args these cases were written for.
 * @param trackIndex - The source track
 * @param name - The copy's name
 * @param color - The copy's color
 * @param withoutClips - Whether the copy drops its clips
 * @param withoutDevices - Whether the copy drops its devices
 * @param routeToSource - Whether the copy feeds the source
 * @returns The copy's entry
 */
function duplicateTrack(
  trackIndex: number,
  name?: string,
  color?: string,
  withoutClips?: boolean,
  withoutDevices?: boolean,
  routeToSource?: boolean,
): TrackCopyEntry {
  const entry = duplicateTrackCopy(
    trackIndex,
    { name, color },
    { withoutClips, withoutDevices },
    () => {},
  );

  // Routing waits until every copy exists, which is the call's last step.
  if (routeToSource) {
    routeTrackCopy(entry, LiveAPI.from(entry.id), trackIndex);
  }

  return entry;
}

/**
 * Duplicates track 0 with routeToSource on.
 * @returns The copy's entry
 */
function duplicateWithRouteToSource(): TrackCopyEntry {
  return duplicateTrack(0, undefined, undefined, false, false, true);
}

describe("duplicate-track", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    registerLiveSetWithThreeTracks();
  });

  describe("duplicateTrack", () => {
    it("should duplicate a track and return basic info", () => {
      const liveSet = registerLiveSetWithThreeTracks();

      const newTrack = registerPendingMockObject("live_set/tracks/1", {
        path: livePath.track(1),
        properties: { devices: [], clip_slots: [], arrangement_clips: [] },
      });

      const result = duplicateTrack(0);

      expect(result).toStrictEqual({
        path: "t1",
        id: "live_set/tracks/1",
        clips: [],
      });

      expect(liveSet.call).toHaveBeenCalledWith("duplicate_track", 0);
      // No name/color/routeToSource → none of those side effects fire.
      expect(newTrack.set).not.toHaveBeenCalledWith("name", expect.anything());
    });

    it("should set name when provided", () => {
      const newTrack = registerPendingMockObject("live_set/tracks/1", {
        path: livePath.track(1),
        properties: { devices: [], clip_slots: [], arrangement_clips: [] },
      });

      duplicateTrack(0, "New Track");

      expect(newTrack.set).toHaveBeenCalledWith("name", "New Track");
    });

    it("should delete all devices when withoutDevices is true", () => {
      expect.hasAssertions();
      const newTrack = registerPendingMockObject("live_set/tracks/1", {
        path: livePath.track(1),
        properties: {
          devices: children("device0", "device1", "device2"),
          clip_slots: [],
          arrangement_clips: [],
        },
      });

      duplicateTrack(0, undefined, undefined, false, true);

      expectDeleteDeviceCalls(newTrack, 3);
    });

    // The track exists by then, so a skip would hide it from the caller.
    it("keeps a copy that exists when stripping its devices throws", () => {
      const newTrack = registerPendingMockObject("live_set/tracks/1", {
        path: livePath.track(1),
        properties: {
          devices: children("device0"),
          clip_slots: [],
          arrangement_clips: [],
        },
      });

      newTrack.methods.delete_device = () => {
        throw new Error("Live is unhappy");
      };

      expect(
        duplicateTrack(0, undefined, undefined, false, true),
      ).toStrictEqual({
        path: "t1",
        id: "live_set/tracks/1",
        clips: [],
        detail: "the track was made, but setting it up failed: Live is unhappy",
      });
    });

    it("keeps a copy that exists when naming it throws", () => {
      const newTrack = registerPendingMockObject("live_set/tracks/1", {
        path: livePath.track(1),
        properties: { devices: [], clip_slots: [], arrangement_clips: [] },
      });

      newTrack.set.mockImplementation(() => {
        throw new Error("name refused");
      });

      expect(duplicateTrack(0, "New Track")).toStrictEqual({
        path: "t1",
        id: "live_set/tracks/1",
        clips: [],
        detail:
          "the track was made, but naming or coloring it didn't finish: name refused",
      });
    });

    it("should delete clips when withoutClips is true", () => {
      const { newTrack } = registerDuplicatedTrackSlots(
        [true, false],
        ["arrClip0"],
      );

      duplicateTrack(0, undefined, undefined, true);

      // Should delete arrangement clips on the track
      expect(newTrack.call).toHaveBeenCalledWith("delete_clip", "id arrClip0");
    });

    it("says on the copy's entry when this_device can't be read", () => {
      vi.mocked(getHostTrackIndex).mockReturnValueOnce(0);
      const newTrack = registerPendingMockObject("live_set/tracks/1", {
        path: livePath.track(1),
        properties: { devices: [], clip_slots: [], arrangement_clips: [] },
      });
      const realFrom = LiveAPI.from.bind(LiveAPI);
      const spy = vi
        .spyOn(LiveAPI, "from")
        .mockImplementation((idOrPath: Parameters<typeof realFrom>[0]) => {
          if (idOrPath === "this_device") {
            throw new Error("Live API not ready");
          }

          return realFrom(idOrPath);
        });

      try {
        const result = duplicateTrack(0);

        expect(result.path).toBe("t1");
        expect(result.detail).toBe(
          "could not check the new track for the Producer Pal device",
        );
        expect(newTrack.call).not.toHaveBeenCalledWith(
          "delete_device",
          expect.anything(),
        );
      } finally {
        spy.mockRestore();
      }
    });

    it("should return empty clips array when no clips exist", () => {
      registerPendingMockObject("live_set/tracks/1", {
        path: livePath.track(1),
        properties: { devices: [], clip_slots: [], arrangement_clips: [] },
      });

      const result = duplicateTrack(0);

      expect(result.clips).toHaveLength(0);
    });

    it("should configure routing when routeToSource is true", () => {
      const sourceTrack = registerMockObject("live_set/tracks/0", {
        path: livePath.track(0),
        properties: {
          name: "Source Track",
          arm: 0,
          input_routing_type: { display_name: "Audio In" },
          available_input_routing_types: [
            { display_name: "No Input", identifier: "no_input_id" },
          ],
        },
      });

      registerPendingMockObject("live_set/tracks/1", {
        path: livePath.track(1),
        properties: {
          devices: [],
          clip_slots: [],
          arrangement_clips: [],
          available_output_routing_types: [
            { display_name: "Source Track", identifier: "source_track_id" },
          ],
        },
      });

      duplicateWithRouteToSource();

      // Should arm source track
      expect(sourceTrack.set).toHaveBeenCalledWith("arm", true);
    });

    interface SourceConfig {
      arm?: number;
      input_routing_type: { display_name: string };
      available_input_routing_types?: Array<{
        display_name: string;
        identifier: string;
      }>;
    }

    interface OutputRoutingType {
      display_name: string;
      identifier: string;
    }

    // Helper to register routing mocks with JSON-encoded routing properties
    function setupRoutingMocks(
      sourceConfig: SourceConfig,
      outputRoutingTypes: OutputRoutingType[],
    ): { sourceTrack: RegisteredMockObject; newTrack: RegisteredMockObject } {
      const sourceTrack = registerMockObject("live_set/tracks/0", {
        path: livePath.track(0),
        properties: {
          name: "Source Track",
          arm: sourceConfig.arm ?? 0,
          input_routing_type: JSON.stringify({
            input_routing_type: sourceConfig.input_routing_type,
          }),
          available_input_routing_types: JSON.stringify({
            available_input_routing_types:
              sourceConfig.available_input_routing_types ?? [],
          }),
        },
      });
      const newTrack = registerPendingMockObject("live_set/tracks/1", {
        path: livePath.track(1),
        properties: {
          devices: [],
          clip_slots: [],
          arrangement_clips: [],
          available_output_routing_types: JSON.stringify({
            available_output_routing_types: outputRoutingTypes,
          }),
        },
      });

      return { sourceTrack, newTrack };
    }

    it("says nothing when the source was already armed and silent", () => {
      setupRoutingMocks(
        { arm: 1, input_routing_type: { display_name: "No Input" } },
        [{ display_name: "Source Track", identifier: "source_track_id" }],
      );

      const result = duplicateWithRouteToSource();

      expect(result).not.toHaveProperty("detail");
      expect(capturedWarnings()).toStrictEqual([]);
    });

    it.each([
      {
        desc: "says the source name is not an output option",
        outputRouting: [
          { display_name: "Other Track", identifier: "other_track_id" },
        ],
        expectedReason:
          'not routed to the source: no output option named "Source Track"',
      },
      {
        desc: "says which name is ambiguous when two tracks share it",
        outputRouting: [
          { display_name: "Source Track", identifier: "source_track_id_1" },
          { display_name: "Source Track", identifier: "source_track_id_2" },
        ],
        expectedReason:
          'not routed to the source: 2 tracks are named "Source Track"; rename one',
      },
    ])("$desc", ({ outputRouting, expectedReason }) => {
      setupRoutingMocks(
        { arm: 1, input_routing_type: { display_name: "No Input" } },
        outputRouting,
      );

      const result = duplicateWithRouteToSource();

      expect(result.detail).toBe(expectedReason);
      // The copy's entry carries it, so nothing warns about it.
      expect(capturedWarnings()).toStrictEqual([]);
    });

    it.each([
      {
        desc: "reports arming the source and silencing its input",
        availableInputRouting: [
          { display_name: "No Input", identifier: "no_input_id" },
          { display_name: "Audio In", identifier: "audio_in_id" },
        ],
        expectedReason:
          'source track t0 (id live_set/tracks/0): armed it, set its input to "No Input"',
      },
      {
        desc: "reports an input it could not silence",
        availableInputRouting: [
          { display_name: "Audio In", identifier: "audio_in_id" },
        ],
        expectedReason:
          'source track t0 (id live_set/tracks/0): armed it, could not set its input to "No Input": it has no such input',
      },
    ])("$desc", ({ availableInputRouting, expectedReason }) => {
      setupRoutingMocks(
        {
          arm: 0,
          input_routing_type: { display_name: "Audio In" },
          available_input_routing_types: availableInputRouting,
        },
        [{ display_name: "Source Track", identifier: "source_track_id" }],
      );

      const result = duplicateWithRouteToSource();

      expect(result.detail).toBe(expectedReason);
      expect(capturedWarnings()).toStrictEqual([]);
    });

    it.each([
      {
        desc: "says a source that ignored the arm stayed unarmed",
        track: { can_be_armed: 1 },
        reason: "the track stayed unarmed",
      },
      {
        desc: "says a source that can't be armed wasn't",
        track: { can_be_armed: 0 },
        reason: "this track can't be armed",
      },
      {
        desc: "says a frozen source wasn't armed",
        track: { can_be_armed: 0, is_frozen: 1 },
        reason: "the track is frozen; unfreeze it first",
      },
    ])("$desc", ({ track, reason }) => {
      const { sourceTrack } = setupRoutingMocks(
        { arm: 0, input_routing_type: { display_name: "No Input" } },
        [{ display_name: "Source Track", identifier: "source_track_id" }],
      );

      Object.assign(sourceTrack.properties, track);
      ignoresWritesTo(sourceTrack, "arm");

      expect(duplicateWithRouteToSource().detail).toBe(
        `source track t0 (id live_set/tracks/0): could not arm it: ${reason}`,
      );
    });

    it("should delete session clips when withoutClips is true", () => {
      registerPendingMockObject("live_set/tracks/1", {
        path: livePath.track(1),
        properties: {
          devices: [],
          clip_slots: children("slot0", "emptySlot"),
          arrangement_clips: [],
        },
      });
      const slot0 = registerPendingMockObject("slot0", {
        path: livePath.track(1).clipSlot(0),
        properties: { has_clip: 1 },
      });
      const emptySlot = registerPendingMockObject("emptySlot", {
        path: livePath.track(1).clipSlot(1),
        properties: { has_clip: 0 },
      });

      duplicateTrack(0, undefined, undefined, true);

      expect(slot0.call).toHaveBeenCalledWith("delete_clip");
      // An empty slot (has_clip 0) is skipped, not deleted.
      expect(emptySlot.call).not.toHaveBeenCalledWith("delete_clip");
    });

    it("should not set color when color is not provided", () => {
      const newTrack = registerPendingMockObject("live_set/tracks/1", {
        path: livePath.track(1),
        properties: { devices: [], clip_slots: [], arrangement_clips: [] },
      });

      duplicateTrack(0, "Named Track");

      expect(newTrack.set).toHaveBeenCalledWith("name", "Named Track");
      // color should not be set (setColor is not called)
      expect(newTrack.set).not.toHaveBeenCalledWith("color", expect.anything());
    });

    it("should skip clip slots without clips when collecting session clips", () => {
      registerDuplicatedTrackSlots([false, false]);

      const result = duplicateTrack(0);

      expect(result.clips).toHaveLength(0);
    });

    it("should collect arrangement clips when withoutClips is false", () => {
      const arrClipId = "arr_clip_456";

      registerLiveSetWithThreeTracks({
        signature_numerator: 4,
        signature_denominator: 4,
      });
      registerPendingMockObject("live_set/tracks/1", {
        path: livePath.track(1),
        properties: {
          devices: [],
          clip_slots: [],
          arrangement_clips: children(arrClipId),
        },
      });
      registerPendingMockObject(arrClipId, {
        path: livePath.track(1).arrangementClip(0),
        properties: {
          is_arrangement_clip: 1,
          start_time: 8,
        },
      });

      const result = duplicateTrack(0, undefined, undefined, false); // withoutClips=false (default)

      // Should collect arrangement clips
      expect(result.clips.length).toBeGreaterThan(0);
      expect(result.clips[0]!.id).toBe(arrClipId);
      // No index fields: the path is the whole address, and start_time 8 in
      // 4/4 is bar 3 beat 1 on the new track.
      expect(result.clips[0]).not.toHaveProperty("trackIndex");
      expect(result.clips[0]).toHaveProperty("path", "t1[3|1]");
    });
  });
});
