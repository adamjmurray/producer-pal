// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  type RegisteredMockObject,
  clearMockRegistry,
  mockNonExistentObjects,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  buildTrackPath,
  updateClipSlotSelection,
  updateDeviceSelection,
  updateHighlightedClipSlot,
  updateTrackSelection,
} from "#src/tools/session/helpers/selection-updates.ts";
import { select } from "#src/tools/session/select.ts";
import {
  resetSelectTestState,
  setupAppViewMock,
  setupSongViewMock,
} from "./select-test-helpers.ts";

/**
 * Register the song view backing mock and return both it (for `set` spy
 * assertions) and a real LiveAPI instance (which carries the prototype
 * methods like `setProperty`) to pass into the helpers under test.
 * @returns The backing mock and a LiveAPI instance for the song view
 */
function setupSongView(): { mock: RegisteredMockObject; api: LiveAPI } {
  const mock = registerMockObject("song-view", {
    path: livePath.view.song,
    type: "Song.View",
  });

  return { mock, api: LiveAPI.from(livePath.view.song) };
}

describe("selection-updates", () => {
  beforeEach(() => {
    clearMockRegistry();
  });

  describe("buildTrackPath", () => {
    it("defaults to the regular category when none is given", () => {
      expect(String(buildTrackPath(undefined, 2))).toBe(
        String(livePath.track(2)),
      );
    });

    it("returns null for a return track with no index", () => {
      expect(buildTrackPath("return", null)).toBeNull();
    });

    it("returns null for a regular track with no index", () => {
      expect(buildTrackPath("regular", null)).toBeNull();
    });

    it("returns the master path regardless of index", () => {
      expect(String(buildTrackPath("master", null))).toBe(
        String(livePath.masterTrack()),
      );
    });

    it("returns null for an unknown category", () => {
      expect(buildTrackPath("bogus", 0)).toBeNull();
    });
  });

  describe("updateTrackSelection", () => {
    it("selects by id without category or index", () => {
      const { mock, api } = setupSongView();

      registerMockObject("track-1", {
        path: String(livePath.track(0)),
        type: "Track",
      });

      const result = updateTrackSelection({
        songView: api,
        trackId: "track-1",
      });

      expect(result.selectedTrackId).toBe("id track-1");
      expect(mock.set).toHaveBeenCalledWith("selected_track", "id track-1");
    });

    it("selects by index alone", () => {
      const { api } = setupSongView();

      registerMockObject("track-by-index", {
        path: String(livePath.track(1)),
        type: "Track",
      });

      const result = updateTrackSelection({ songView: api, trackIndex: 1 });

      expect(result.selectedTrackId).toBe("id track-by-index");
    });

    it("selects nothing when no track is named at all", () => {
      const { mock, api } = setupSongView();

      expect(updateTrackSelection({ songView: api })).toStrictEqual({});
      expect(mock.set).not.toHaveBeenCalled();
    });
  });

  describe("updateDeviceSelection", () => {
    it("selects the device a path was already resolved to", () => {
      const { mock, api } = setupSongView();

      registerMockObject("device-at-path", {
        path: `${String(livePath.track(1))} devices 0`,
        type: "Device",
      });

      const device = updateDeviceSelection({
        songView: api,
        resolvedDevice: LiveAPI.from(`${String(livePath.track(1))} devices 0`),
      });

      expect(device?.id).toBe("device-at-path");
      expect(mock.call).toHaveBeenCalledWith(
        "select_device",
        "id device-at-path",
      );
    });
  });

  describe("updateHighlightedClipSlot", () => {
    it("does nothing when no clip slot is given", () => {
      const { mock, api } = setupSongView();

      updateHighlightedClipSlot({ songView: api });

      expect(mock.set).not.toHaveBeenCalled();
    });

    it("does nothing when the clip slot does not exist", () => {
      mockNonExistentObjects();
      const { mock, api } = setupSongView();

      updateHighlightedClipSlot({
        songView: api,
        clipSlot: { trackIndex: 9, sceneIndex: 9 },
      });

      expect(mock.set).not.toHaveBeenCalled();
    });
  });

  // A slot that isn't there is refused before this runs — see select-path.test.ts.
  describe("updateClipSlotSelection", () => {
    it("returns true but skips selecting the clip when the clip object is gone", () => {
      mockNonExistentObjects();
      const { mock, api } = setupSongView();

      // Clip slot exists and reports a clip, but the clip object itself does not.
      registerMockObject("clipslot-0-0", {
        path: String(livePath.track(0).clipSlot(0)),
        type: "ClipSlot",
        properties: { has_clip: 1 },
      });

      const result = updateClipSlotSelection({
        songView: api,
        clipSlot: { trackIndex: 0, sceneIndex: 0 },
      });

      expect(result).toBe(true);
      expect(mock.set).not.toHaveBeenCalledWith(
        "detail_clip",
        expect.anything(),
      );
    });
  });
});

/** A rack on t1 with a device in its chain, and a device on rt0 and on mt. */
function setupSet(): RegisteredMockObject {
  resetSelectTestState();
  setupAppViewMock();

  const track = livePath.track(1);
  const objects = [
    ["track_1", track, "Track", { devices: children("rack") }],
    ["return_0", livePath.returnTrack(0), "Track", {}],
    ["main", livePath.masterTrack(), "Track", {}],
    ["rack", track.device(0), "Device", { chains: children("chain") }],
    ["chain", track.device(0).chain(0), "Chain", {}],
    ["nested", track.device(0).chain(0).device(0), "Device", {}],
    ["return_device", livePath.returnTrack(0).device(0), "Device", {}],
    ["main_device", livePath.masterTrack().device(0), "Device", {}],
    ["arrangement_clip", track.arrangementClip(0), "Clip", {}],
  ] as const;

  for (const [id, path, type, properties] of objects) {
    registerMockObject(id, { path, type, properties });
  }

  return setupSongViewMock();
}

// Live's select_device and detail_clip don't reliably show the track their
// target is on, so select has to select that track itself.
describe("select shows the track a target is on", () => {
  let songView: RegisteredMockObject;

  beforeEach(() => {
    songView = setupSet();
  });

  it.each([
    ["a device by path", { path: "t1/d0" }, "track_1", "rack"],
    ["a device by id", { id: "rack" }, "track_1", "rack"],
    ["a device in a rack", { path: "t1/d0/c0/d0" }, "track_1", "nested"],
    ["a return's device", { path: "rt0/d0" }, "return_0", "return_device"],
    ["the main track's device", { path: "mt/d0" }, "main", "main_device"],
    ["a rack chain", { path: "t1/d0/c0" }, "track_1", "rack"],
  ])("for %s, before selecting it", (_what, args, trackId, deviceId) => {
    select(args);

    expect(songView.set).toHaveBeenCalledWith(
      "selected_track",
      `id ${trackId}`,
    );
    expect(songView.call).toHaveBeenCalledWith(
      "select_device",
      `id ${deviceId}`,
    );
    expect(songView.set.mock.invocationCallOrder[0]).toBeLessThan(
      songView.call.mock.invocationCallOrder[0] as number,
    );
  });

  it("for an arrangement clip by id, before opening it", () => {
    select({ id: "arrangement_clip" });

    expect(songView.set.mock.calls).toStrictEqual([
      ["selected_track", "id track_1"],
      ["detail_clip", "id arrangement_clip"],
    ]);
  });
});
