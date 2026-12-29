// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Live drops a device's automation when it moves to another track, so its entry
// says so. A move that stays on the track says nothing.

import { beforeEach, describe, expect, it } from "vitest";
import { capturedWarnings } from "#src/shared/max/v8-warning-capture.ts";
import { type PathLike } from "#src/shared/live-api-path-builders.ts";
import {
  MOVED_OFF_TRACK,
  children,
  livePath,
  mockWorkingDeviceMoves,
  registerMockObject,
  updateDevice,
} from "#src/tools/device/update/tests/update-device-test-helpers.ts";
import { updateDeviceTarget } from "#src/tools/device/update/helpers/update-device-target.ts";

const RACK = livePath.track(0).device(0);
const OTHER_RACK = livePath.track(1).device(0);

/**
 * Register a track holding devices.
 * @param id - Its id
 * @param path - Its path
 * @param deviceIds - What it holds
 */
function registerTrack(
  id: string,
  path: PathLike,
  ...deviceIds: string[]
): void {
  registerMockObject(id, {
    path,
    type: "Track",
    properties: { devices: children(...deviceIds) },
  });
}

/**
 * Register a rack with two chains, the first holding one device.
 * @param id - Its id, which its chains and device are named after
 * @param path - Its path
 */
function registerRack(id: string, path: typeof RACK): void {
  registerMockObject(id, {
    path,
    type: "RackDevice",
    properties: {
      chains: children(`${id}-c0`, `${id}-c1`),
      can_have_chains: 1,
      can_have_drum_pads: 0,
    },
  });
  registerMockObject(`${id}-c0`, {
    path: path.chain(0),
    type: "Chain",
    properties: { devices: children(`${id}-inner`) },
  });
  registerMockObject(`${id}-c1`, {
    path: path.chain(1),
    type: "Chain",
    properties: { devices: children() },
  });
  registerMockObject(`${id}-inner`, {
    path: path.chain(0).device(0),
    type: "Device",
  });
}

describe("updateDevice - automation a move costs", () => {
  beforeEach(() => {
    mockWorkingDeviceMoves();
    registerTrack("track-0", livePath.track(0), "rack", "effect");
    registerTrack("track-1", livePath.track(1), "other-rack");
    registerTrack("return-0", livePath.returnTrack(0));
    registerTrack("return-1", livePath.returnTrack(1), "on-return");
    registerTrack("main", livePath.masterTrack());
    registerMockObject("effect", {
      path: livePath.track(0).device(1),
      type: "Device",
    });
    registerMockObject("on-return", {
      path: livePath.returnTrack(1).device(0),
      type: "Device",
    });
    registerRack("rack", RACK);
    registerRack("other-rack", OTHER_RACK);
  });

  it.each([
    ["another track", "effect", "t1/d+", "t1/d1"],
    ["a return track", "effect", "rt0/d+", "rt0/d0"],
    ["the main track", "effect", "mt/d+", "mt/d0"],
    ["a track of the same index", "on-return", "t1/d+", "t1/d1"],
    ["another return track", "on-return", "rt0/d+", "rt0/d0"],
    ["a chain on another track", "effect", "t1/d0/c1/d+", "t1/d0/c1/d0"],
    ["another track's chain", "rack-inner", "t1/d0/c1/d+", "t1/d0/c1/d0"],
  ])("says it is gone after a move to %s", (_where, id, toPath, path) => {
    expect(updateDevice({ id, toPath })).toStrictEqual({
      id,
      path,
      detail: MOVED_OFF_TRACK,
    });
    expect(capturedWarnings()).toStrictEqual([]);
  });

  it.each([
    ["a slot on its own track", "effect", "t0/d0", "t0/d0"],
    ["a chain on its own track", "effect", "t0/d0/c1/d+", "t0/d0/c1/d0"],
    ["another chain of its rack", "rack-inner", "t0/d0/c1/d+", "t0/d0/c1/d0"],
  ])("says nothing after a move to %s", (_where, id, toPath, path) => {
    expect(updateDevice({ id, toPath })).toStrictEqual({ id, path });
  });

  it("says it once when a preset had already replaced the device", () => {
    const { entry } = updateDeviceTarget(
      LiveAPI.from("effect"),
      { toPath: "t1/d+" },
      undefined,
      { replaced: true },
    );

    expect(entry).toHaveProperty(
      "detail",
      "the preset replaced the device with a new one (new id); any automation on the old device is gone",
    );
  });

  it("still says it when the preset kept the device", () => {
    const { entry } = updateDeviceTarget(
      LiveAPI.from("effect"),
      { toPath: "t1/d+" },
      undefined,
      { replaced: false },
    );

    expect(entry).toHaveProperty("detail", MOVED_OFF_TRACK);
  });
});
