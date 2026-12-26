// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// A frozen track plays its freeze audio, so a change to what Live rendered into
// it isn't heard. Every tool that can make one there says so on its entry.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  type RegisteredMockObject,
  mockNonExistentObjects,
  registerMockObject,
  simulateMockDeletes,
} from "#src/test/mocks/mock-registry.ts";
import { deleteObject } from "#src/tools/actions/delete/delete.ts";
import { duplicate } from "#src/tools/actions/duplicate/duplicate.ts";
import { setupMidiClipMock } from "#src/tools/clip/update/helpers/update-clip-test-helpers.ts";
import { updateClip } from "#src/tools/clip/update/update-clip.ts";
import { createDevice } from "#src/tools/device/create/create-device.ts";
import { mockWorkingDeviceMoves } from "#src/tools/device/update/tests/update-device-test-helpers.ts";
import { updateDevice } from "#src/tools/device/update/update-device.ts";
import { updateTrack } from "#src/tools/track/update/update-track.ts";

vi.mock(
  import("#src/live-api-adapter/protocols/node-request-v8-protocol.ts"),
  () => ({ requestNode: vi.fn(), handleNodeResponse: vi.fn() }),
);

const NOTE = "track t2 is frozen: not heard until the user unfreezes it";

let frozenTrack: RegisteredMockObject;

/**
 * A track with a clip in its first slot, one at 1|1 and two devices.
 * @param index - The track's index; ids are built from it
 * @param frozen - Whether it is frozen
 * @returns The track
 */
function registerTrack(index: number, frozen: boolean): RegisteredMockObject {
  const devices = [`t${index}-first`, `t${index}-second`];

  for (const [i, id] of devices.entries()) {
    registerMockObject(id, {
      path: livePath.track(index).device(i),
      type: "Device",
      properties: { name: "Reverb", type: 2, can_compare_ab: 1 },
    });
  }

  registerMockObject(`t${index}-slot`, {
    path: livePath.track(index).clipSlot(0),
    properties: { has_clip: 1 },
  });

  const session = registerMockObject(`t${index}-clip`, {
    path: livePath.track(index).clipSlot(0).clip(),
    type: "Clip",
  });
  const arranged = registerMockObject(`t${index}-arranged`, {
    path: livePath.track(index).arrangementClip(0),
    type: "Clip",
  });

  setupMidiClipMock(session);
  setupMidiClipMock(arranged, {
    is_arrangement_clip: 1,
    start_time: 0,
    end_time: 8,
  });

  return registerMockObject(`t${index}`, {
    path: livePath.track(index),
    type: "Track",
    properties: {
      devices: children(...devices),
      arrangement_clips: children(`t${index}-arranged`),
      has_midi_input: 1,
      is_frozen: frozen ? 1 : 0,
    },
  });
}

/** Put a Drum Rack at t2/d2 with one chain on its C1 pad. */
function registerDrumRack(): void {
  const rack = livePath.track(2).device(2);

  frozenTrack.properties.devices = children(
    "t2-first",
    "t2-second",
    "drum-rack",
  );

  registerMockObject("drum-rack", {
    path: rack,
    type: "RackDevice",
    properties: {
      can_have_drum_pads: 1,
      chains: children("drum-chain"),
      drum_pads: children("pad"),
    },
  });
  registerMockObject("pad", {
    path: rack.drumPad(36),
    type: "DrumPad",
    properties: { note: 36, chains: children("drum-chain") },
  });
  registerMockObject("drum-chain", {
    path: rack.chain(0),
    type: "DrumChain",
    properties: { in_note: 36 },
  });
}

/** Make the frozen track's next inserted device an empty rack at t2/d0. */
function insertsRack(): void {
  const rack = livePath.track(2).device(0);

  frozenTrack.call.mockImplementation(() => {
    registerMockObject("rack", {
      path: rack,
      type: "RackDevice",
      properties: { chains: children("rack-chain") },
    });
    registerMockObject("rack-chain", {
      path: rack.chain(0),
      type: "Chain",
      properties: { devices: [] },
    });

    return ["id", "rack"];
  });
}

beforeEach(() => {
  mockNonExistentObjects();
  mockWorkingDeviceMoves();
  simulateMockDeletes();
  registerTrack(1, false);
  frozenTrack = registerTrack(2, true);
  registerDrumRack();
  // The remote script copies t2/d0 to t2/d1.
  vi.mocked(requestNode).mockResolvedValue({
    success: true,
    result: { available: true, index: 1 },
  });
});

describe("a write on a frozen track says it isn't heard", () => {
  it.each<[string, () => object | Promise<object>, object]>([
    [
      "update-clip",
      () => updateClip({ path: "t2/s0", quantize: 1 }),
      { id: "t2-clip", path: "t2/s0" },
    ],
    [
      "update-clip in the arrangement",
      () => updateClip({ path: "t2[1|1]", quantize: 1 }),
      { id: "t2-arranged", path: "t2[1|1]" },
    ],
    [
      "create-device",
      () => createDevice({ deviceName: "Reverb", path: "t2/d+" }),
      { id: expect.any(String), path: "t2/d3" },
    ],
    [
      "update-device",
      () => updateDevice({ path: "t2/d0", abCompare: "a" }),
      { id: "t2-first", path: "t2/d0" },
    ],
    [
      "update-device on a chain",
      () => updateDevice({ path: "t2/d2/c0", mute: true }),
      { id: "drum-chain", path: "t2/d2/pC1/c0" },
    ],
    [
      "update-device on a drum pad",
      () => updateDevice({ path: "t2/d2/pC1", mute: true }),
      { id: "pad", path: "t2/d2/pC1" },
    ],
    [
      "update-device, moved onto it",
      () => updateDevice({ path: "t1/d0", toPath: "t2/d+" }),
      { id: "t1-first", path: "t2/d3" },
    ],
    [
      "update-device wrapping it",
      () => {
        insertsRack();

        return updateDevice({ path: "t2/d0", wrapInRack: true });
      },
      { id: "rack", path: "t2/d0", type: "audio-effect-rack", deviceCount: 1 },
    ],
    [
      "duplicate",
      () => duplicate({ type: "device", path: "t2/d0" }),
      { id: "t2-second", path: "t2/d1" },
    ],
    [
      "delete",
      () => deleteObject({ type: "device", path: "t2/d0" }),
      { id: "t2-first", deletedPath: "t2/d0" },
    ],
  ])("%s", async (_tool, run, entry) => {
    expect(await run()).toStrictEqual({ ...entry, detail: NOTE });
  });

  it("only on the entries of targets on it, reading each track once", () => {
    expect(
      updateDevice({ path: "t2/d0,t1/d0,t2/d1", abCompare: "a" }),
    ).toStrictEqual([
      { id: "t2-first", path: "t2/d0", detail: NOTE },
      { id: "t1-first", path: "t1/d0" },
      { id: "t2-second", path: "t2/d1", detail: NOTE },
    ]);

    const reads = frozenTrack.get.mock.calls.filter(
      ([property]) => property === "is_frozen",
    );

    expect(reads).toHaveLength(1);
  });
});

describe("nothing is said on a frozen track", () => {
  it.each<[string, () => object | Promise<object>]>([
    ["a clip delete", () => deleteObject({ type: "clip", path: "t2/s0" })],
    [
      "a delete that found nothing",
      () => deleteObject({ type: "device", path: "t2/d9" }),
    ],
    ["a clip rename", () => updateClip({ path: "t2/s0", name: "A" })],
    ["a clip trim", () => updateClip({ path: "t2/s0", length: "1bar" })],
    ["a device rename", () => updateDevice({ path: "t2/d0", name: "A" })],
    [
      "a chain's name and color",
      () => updateDevice({ path: "t2/d2/c0", name: "A", color: "#FF0000" }),
    ],
    ["a track write", () => updateTrack({ path: "t2", name: "A" })],
    [
      "a device moved off it",
      () => updateDevice({ path: "t2/d0", toPath: "t1/d+" }),
    ],
  ])("for %s", async (_case, run) => {
    expect(JSON.stringify(await run())).not.toContain("frozen");
  });

  it("for a target that is skipped", () => {
    const entries = updateDevice({ path: "t2/d9,t1/d0", name: "A" });

    expect(entries).toStrictEqual([
      { path: "t2/d9", ok: false, detail: expect.not.stringContaining(NOTE) },
      { id: "t1-first", path: "t1/d0" },
    ]);
  });
});
