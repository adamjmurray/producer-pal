// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// A frozen track plays its freeze audio, so a change to what Live rendered into
// it isn't heard. Every tool that can make one there says so on its entry.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { mockClipNotes } from "#src/test/mocks/mock-clip-notes.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  type RegisteredMockObject,
  lookupMockObject,
  mockNonExistentObjects,
  registerMockObject,
  simulateMockDeletes,
} from "#src/test/mocks/mock-registry.ts";
import { LIVE_API_DEVICE_TYPE_INSTRUMENT } from "#src/tools/constants.ts";
import { deleteObject } from "#src/tools/actions/delete/delete.ts";
import { duplicate } from "#src/tools/actions/duplicate/duplicate.ts";
import { setupMidiClipMock } from "#src/tools/clip/update/helpers/update-clip-test-helpers.ts";
import { updateClip } from "#src/tools/clip/update/update-clip.ts";
import { createDevice } from "#src/tools/device/create/create-device.ts";
import {
  MOVED_OFF_TRACK,
  mockWorkingDeviceMoves,
} from "#src/tools/device/update/tests/update-device-test-helpers.ts";
import { DEVICE_COPY_NOTE } from "#src/tools/actions/duplicate/helpers/duplicate-test-helpers.ts";
import { updateDevice } from "#src/tools/device/update/update-device.ts";
import { updateTrack } from "#src/tools/track/update/update-track.ts";

vi.mock(
  import("#src/live-api-adapter/protocols/node-request-v8-protocol.ts"),
  () => ({ requestNode: vi.fn(), handleNodeResponse: vi.fn() }),
);

const NOTE = "track t2 is frozen: not heard until the user unfreezes it";

interface Detailed {
  detail?: string;
}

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

  const note = { pitch: 60, start_time: 0, duration: 1 };
  const session = registerMockObject(`t${index}-clip`, {
    path: livePath.track(index).clipSlot(0).clip(),
    type: "Clip",
    methods: mockClipNotes([note]).methods,
  });
  const arranged = registerMockObject(`t${index}-arranged`, {
    path: livePath.track(index).arrangementClip(0),
    type: "Clip",
    methods: mockClipNotes([note]).methods,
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

const SAMPLE = { name: "sample", value: "/snare.wav" };
const SAMPLE_READ = [{ name: "sample", value: "/snare.wav" }];

/** Put a Simpler with a sample on the Drum Rack's C1 pad. */
function registerPadSimpler(): void {
  const chain = livePath.track(2).device(2).chain(0);
  const sample = registerMockObject("sample", {
    type: "Sample",
    properties: { file_path: "/kick.wav", gain: 0.5 },
  });

  registerMockObject("drum-chain", {
    path: chain,
    type: "DrumChain",
    properties: { in_note: 36, devices: children("simpler") },
  });
  registerMockObject("simpler", {
    path: chain.device(0),
    type: "SimplerDevice",
    properties: {
      class_display_name: "Simpler",
      multi_sample_mode: 0,
      type: LIVE_API_DEVICE_TYPE_INSTRUMENT,
      sample: children("sample"),
    },
    methods: {
      replace_sample: (path) => {
        sample.properties.file_path = path;

        return null;
      },
    },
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
      "update-device loading a sample into a pad's Simpler",
      () => {
        registerPadSimpler();

        return updateDevice({ path: "t2/d2/pC1", params: [SAMPLE] });
      },
      { id: "pad", path: "t2/d2/pC1", params: SAMPLE_READ },
    ],
    [
      "update-device loading a sample into a chain's Simpler",
      () => {
        registerPadSimpler();

        return updateDevice({ path: "t2/d2/pC1/c0", params: [SAMPLE] });
      },
      { id: "drum-chain", path: "t2/d2/pC1/c0", params: SAMPLE_READ },
    ],
    [
      "update-device, moved onto it",
      () => updateDevice({ path: "t1/d0", toPath: "t2/d+" }),
      { id: "t1-first", path: "t2/d3", detail: `${MOVED_OFF_TRACK}; ${NOTE}` },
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
      {
        id: "t2-second",
        path: "t2/d1",
        detail: `${DEVICE_COPY_NOTE}; ${NOTE}`,
      },
    ],
    [
      "delete",
      () => deleteObject({ type: "device", path: "t2/d0" }),
      { id: "t2-first", deletedPath: "t2/d0" },
    ],
  ])("%s", async (_tool, run, entry) => {
    expect(await run()).toStrictEqual({ detail: NOTE, ...entry });
  });

  it.each<[string, object]>([
    ["beside an option it refuses", { abCompare: "a", mute: true }],
    ["beside a move that failed", { abCompare: "a", toPath: "t9/d0" }],
  ])("when something else landed %s", (_case, args) => {
    expect(
      (updateDevice({ path: "t2/d0", name: "A", ...args }) as Detailed).detail,
    ).toContain(NOTE);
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
      "a device rename beside an option it refuses",
      () => updateDevice({ path: "t2/d0", name: "A", mute: true }),
    ],
    [
      "a device rename beside a move that failed",
      () => updateDevice({ path: "t2/d0", name: "A", toPath: "t9/d0" }),
    ],
    [
      "a chain rename beside a move it refuses",
      () => updateDevice({ path: "t2/d2/c0", name: "A", toPath: "t1/d+" }),
    ],
    [
      "a device moved off it",
      () => updateDevice({ path: "t2/d0", toPath: "t1/d+" }),
    ],
  ])("for %s", async (_case, run) => {
    expect(JSON.stringify(await run())).not.toContain("frozen");
  });

  it("for a device update that failed before anything unheard landed", () => {
    lookupMockObject("t2-first")?.call.mockImplementation(() => {
      throw new Error("Live refused it");
    });

    const entry = updateDevice({ path: "t2/d0", name: "A", abCompare: "save" });

    expect(entry).toStrictEqual({
      id: "t2-first",
      path: "t2/d0",
      detail: expect.stringContaining("already changed: name"),
    });
    expect(JSON.stringify(entry)).not.toContain("frozen");
  });

  it("for a target that is skipped", () => {
    const entries = updateDevice({ path: "t2/d9,t1/d0", name: "A" });

    expect(entries).toStrictEqual([
      { path: "t2/d9", ok: false, detail: expect.not.stringContaining(NOTE) },
      { id: "t1-first", path: "t1/d0" },
    ]);
  });
});
