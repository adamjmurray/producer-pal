// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Looking up an id that no longer exists prints "invalid id" in the Max
// Console, so a successful delete must not do it. It confirms the delete from
// the list that held the object instead. One table over every delete type, so
// a new one can't skip the rule.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "#src/live-api-adapter/live-api-extensions.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  isMockObjectDeleted,
  registerMockObject,
  simulateMockDeletes,
} from "#src/test/mocks/mock-registry.ts";
import {
  putClipsInScene,
  registerSceneWorld,
} from "#src/tools/shared/clip/slot-contents/tests/scene-world-test-helpers.ts";
import { deleteObject } from "../../delete.ts";
import { PAIR, setUpGroupSet } from "../group/delete-group-test-helpers.ts";

interface DeleteCase {
  /** Test name */
  name: string;
  /** Tool-level type to delete as */
  type: string;
  /** ID of the object to delete */
  id: string;
  /** What the call says when Live refuses and the object survives */
  survivor: string;
  /**
   * Registers the object, its parent with the list that holds it, and what the
   * delete call needs. When `refuse` is set, Live's delete does nothing.
   */
  setup: (refuse: boolean) => void;
}

const noop = (): null => null;
const track0 = livePath.track(0);
const rackPath = String(track0.device(0));

const CASES: DeleteCase[] = [
  {
    name: "track",
    type: "track",
    id: "track_1",
    survivor: "track t1 (id track_1) still exists, so Live did not delete it",
    setup: (refuse) => {
      registerMockObject("live_set", {
        path: livePath.liveSet,
        properties: { tracks: children("track_0", "track_1") },
        methods: refuse ? { delete_track: noop } : {},
      });
      registerMockObject("track_0", { path: String(track0), type: "Track" });
      registerMockObject("track_1", {
        path: String(livePath.track(1)),
        type: "Track",
      });
    },
  },
  {
    name: "return track",
    type: "track",
    id: "return_0",
    survivor: "track rt0 (id return_0) still exists, so Live did not delete it",
    setup: (refuse) => {
      registerMockObject("live_set", {
        path: livePath.liveSet,
        properties: { return_tracks: children("return_0") },
        methods: refuse ? { delete_return_track: noop } : {},
      });
      registerMockObject("return_0", {
        path: String(livePath.returnTrack(0)),
        type: "Track",
      });
    },
  },
  {
    name: "scene",
    type: "scene",
    id: "scene_0",
    survivor: "scene s0 (id scene_0) still exists, so Live did not delete it",
    setup: (refuse) => {
      registerMockObject("live_set", {
        path: livePath.liveSet,
        properties: { scenes: children("scene_0", "scene_1") },
        methods: refuse ? { delete_scene: noop } : {},
      });
      registerMockObject("scene_0", {
        path: livePath.scene(0),
        type: "Scene",
      });
    },
  },
  {
    name: "session clip",
    type: "clip",
    id: "clip_0",
    survivor: "clip t0/s0 (id clip_0) still exists, so Live did not delete it",
    setup: (refuse) => {
      registerMockObject("track_0", {
        path: String(track0),
        type: "Track",
        methods: refuse ? { delete_clip: noop } : {},
      });
      registerMockObject("slot_0", {
        path: String(track0.clipSlot(0)),
        properties: { has_clip: 1, clip: children("clip_0") },
      });
      registerMockObject("clip_0", {
        path: track0.clipSlot(0).clip(),
        type: "Clip",
        properties: { is_arrangement_clip: 0 },
      });
    },
  },
  {
    name: "arrangement clip",
    type: "clip",
    id: "clip_0",
    survivor: "still exists, so Live did not delete it",
    setup: (refuse) => {
      registerMockObject("track_0", {
        path: String(track0),
        type: "Track",
        properties: { arrangement_clips: children("clip_0") },
        methods: refuse ? { delete_clip: noop } : {},
      });
      registerMockObject("clip_0", {
        path: track0.arrangementClip(0),
        type: "Clip",
        properties: { is_arrangement_clip: 1, start_time: 0 },
      });
    },
  },
  {
    name: "device on a track",
    type: "device",
    id: "device_0",
    survivor:
      "device t0/d0 (id device_0) still exists, so Live did not delete it",
    setup: (refuse) => {
      registerMockObject("track_0", {
        path: String(track0),
        type: "Track",
        properties: { devices: children("device_0") },
        methods: refuse ? { delete_device: noop } : {},
      });
      registerMockObject("device_0", {
        path: String(track0.device(0)),
        type: "Device",
      });
    },
  },
  {
    name: "device in a chain",
    type: "device",
    id: "device_0",
    survivor:
      "device t0/d0/c0/d0 (id device_0) still exists, so Live did not delete it",
    setup: (refuse) => {
      registerMockObject("rack", { path: rackPath, type: "RackDevice" });
      registerMockObject("chain_0", {
        path: String(track0.device(0).chain(0)),
        type: "Chain",
        properties: { devices: children("device_0") },
        methods: refuse ? { delete_device: noop } : {},
      });
      registerMockObject("device_0", {
        path: String(track0.device(0).chain(0).device(0)),
        type: "Device",
      });
    },
  },
  {
    name: "scene that holds clips",
    type: "scene",
    id: "scene0",
    survivor: "scene s0 (id scene0) still exists, so Live did not delete it",
    setup: (refuse) => {
      registerSceneWorld("13.0", 2);
      putClipsInScene(0, "");

      if (refuse) {
        // Same lists as the world's Live Set, with a delete that does nothing.
        registerMockObject("live_set", {
          path: livePath.liveSet,
          properties: {
            tracks: children("track0", "track1"),
            return_tracks: children("return0", "return1"),
            scenes: children("scene0", "scene1"),
          },
          methods: { delete_scene: noop },
        });
      }
    },
  },
  {
    name: "return-track clip",
    type: "clip",
    id: "clip_0",
    survivor: "clip rt0/s0 (id clip_0) still exists, so Live did not delete it",
    setup: (refuse) => {
      registerMockObject("live_app", {
        path: "live_app",
        methods: { get_version_string: () => "13.0" },
      });
      registerMockObject("return_0", {
        path: String(livePath.returnTrack(0)),
        type: "Track",
      });
      registerMockObject("slot_0", {
        path: String(livePath.returnTrack(0).clipSlot(0)),
        properties: { has_clip: 1, clip: children("clip_0") },
        methods: refuse ? { delete_clip: noop } : {},
      });
      registerMockObject("clip_0", {
        path: livePath.returnTrack(0).clipSlot(0).clip(),
        type: "Clip",
        properties: { is_arrangement_clip: 0 },
      });
    },
  },
  {
    name: "device on the main track",
    type: "device",
    id: "device_0",
    survivor: "still exists, so Live did not delete it",
    setup: (refuse) => {
      registerMockObject("master", {
        path: String(livePath.masterTrack()),
        type: "Track",
        properties: { devices: children("device_0") },
        methods: refuse ? { delete_device: noop } : {},
      });
      registerMockObject("device_0", {
        path: String(livePath.masterTrack().device(0)),
        type: "Device",
      });
    },
  },
  {
    name: "device in a return chain",
    type: "device",
    id: "device_0",
    survivor: "still exists, so Live did not delete it",
    setup: (refuse) => {
      registerMockObject("rack", { path: rackPath, type: "RackDevice" });
      registerMockObject("chain_0", {
        path: String(track0.device(0).returnChain(0)),
        type: "Chain",
        properties: { devices: children("device_0") },
        methods: refuse ? { delete_device: noop } : {},
      });
      registerMockObject("device_0", {
        path: String(track0.device(0).returnChain(0).device(0)),
        type: "Device",
      });
    },
  },
  {
    name: "drum chain",
    type: "chain",
    id: "chain_0",
    survivor: "Live did not remove chain t0/d0/pC1/c0 (id chain_0), so it was",
    setup: (refuse) => {
      registerMockObject("rack", {
        path: rackPath,
        type: "RackDevice",
        properties: {
          can_have_drum_pads: 1,
          chains: children("chain_0"),
          drum_pads: children("pad_36", "pad_37"),
        },
      });
      registerMockObject("chain_0", {
        path: String(track0.device(0).chain(0)),
        type: "DrumChain",
        properties: { in_note: 36 },
      });
      registerMockObject("pad_36", {
        path: track0.device(0).drumPad(36),
        type: "DrumPad",
        properties: { note: 36 },
      });
      registerMockObject("pad_37", {
        path: track0.device(0).drumPad(37),
        type: "DrumPad",
        properties: { note: 37 },
        methods: refuse ? { delete_all_chains: noop } : {},
      });
    },
  },
];

describe("deleteObject confirms a delete without looking up the dead id", () => {
  let lookedUp: string[];

  beforeEach(() => {
    simulateMockDeletes();
    lookedUp = [];

    const from = LiveAPI.from.bind(LiveAPI);

    // Record every lookup of an id that was already deleted by then.
    vi.spyOn(LiveAPI, "from").mockImplementation((idOrPath) => {
      const bare = String(idOrPath).replace(/^id /, "");

      if (isMockObjectDeleted(bare)) {
        lookedUp.push(bare);
      }

      return from(idOrPath);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(CASES)("looks up no dead id after deleting a $name", (c) => {
    c.setup(false);

    expect(() => deleteObject({ id: c.id, type: c.type })).not.toThrow();
    expect(isMockObjectDeleted(c.id)).toBe(true);
    expect(lookedUp).toStrictEqual([]);
  });

  it.each(CASES)("still reports a $name that Live refused", (c) => {
    c.setup(true);

    expect(() => deleteObject({ id: c.id, type: c.type })).toThrow(c.survivor);
  });

  // The group's delete takes the tracks inside it, which the call named too.
  it("looks up no dead id for a track that went with its group", () => {
    setUpGroupSet(PAIR);

    expect(deleteObject({ id: "g, a", type: "track" })).toStrictEqual([
      expect.objectContaining({ id: "g", deletedPath: "t0" }),
      { id: "a", deletedPath: "t1" },
    ]);
    expect(lookedUp).toStrictEqual([]);
  });
});
