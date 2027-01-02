// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// A session clip that is still recording is skipped at every destination,
// before anything changes, and the rest of the call goes ahead.

import { beforeEach, describe, expect, it } from "vitest";
import "../duplicate-mocks-test-helpers.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { setMidiClipType } from "#src/test/helpers/mock-registry-test-helpers.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  lookupMockObject,
  mockNonExistentObjects,
  registerMockObject,
  type RegisteredMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { duplicate } from "#src/tools/actions/duplicate/duplicate.ts";
import { registerTakeLaneTrack } from "#src/tools/shared/arrangement/tests/helpers/take-lane-test-helpers.ts";
import {
  registerLiveLane,
  type LiveLane,
} from "../clip/overwrites/duplicate-live-lane-test-helpers.ts";

const RECORDING = "the clip is still recording; try again once it stops";

/** What Live reports as the length of a session clip that is recording. */
const RECORDING_BEATS = 63_072_000;

/**
 * Put a session clip on track 0, in the scene given.
 * @param id - The clip's id
 * @param scene - Its scene
 * @param isMidi - 1 for MIDI, 0 for audio
 * @param properties - Properties over the defaults
 * @returns The slot holding it
 */
function registerSessionClip(
  id: string,
  scene: number,
  isMidi: number,
  properties: Record<string, unknown> = {},
): RegisteredMockObject {
  const slot = livePath.track(0).clipSlot(scene);

  registerMockObject(id, {
    path: slot.clip(),
    type: "Clip",
    properties: {
      is_midi_clip: isMidi,
      is_audio_clip: 1 - isMidi,
      is_arrangement_clip: 0,
      file_path: isMidi === 1 ? undefined : "/takes/take.wav",
      length: 8,
      loop_end: 8,
      ...properties,
    },
  });

  return registerMockObject(`slot-${id}`, {
    path: slot,
    properties: { has_clip: 1 },
    methods: {
      duplicate_clip_to: (target) => {
        const scenePart = /s(\d+)$/.exec(String(target))?.[1];
        const landed = livePath.track(0).clipSlot(Number(scenePart));

        registerMockObject(`copy-of-${id}`, { path: landed.clip() });

        return null;
      },
    },
  });
}

describe.each([
  ["MIDI", 1],
  ["audio", 0],
])("duplicate - a recording %s clip", (_type, isMidi) => {
  let liveSet: RegisteredMockObject;
  let lane: LiveLane;
  let takeSlot: RegisteredMockObject;

  beforeEach(() => {
    mockNonExistentObjects();
    liveSet = registerMockObject("live_set", {
      path: livePath.liveSet,
      properties: {
        tracks: children("live_set/tracks/0", "live_set/tracks/1"),
        scenes: children("scene0", "scene1", "scene2"),
        signature_numerator: 4,
        signature_denominator: 4,
      },
    });
    lane = registerLiveLane({ trackIndex: 0 });
    lane.track.properties.has_midi_input = isMidi;
    takeSlot = registerSessionClip("take", 0, isMidi, {
      is_recording: 1,
      length: RECORDING_BEATS,
      loop_end: RECORDING_BEATS,
    });
    registerSessionClip("done", 1, isMidi);
    registerMockObject("empty-s2", {
      path: livePath.track(0).clipSlot(2),
      properties: { has_clip: 0 },
    });
  });

  it("is refused on the main lane", async () => {
    await expect(
      duplicate({ type: "clip", id: "take", toPath: "t0[5|1]" }),
    ).rejects.toThrow(RECORDING);
    expect(lane.clips()).toStrictEqual([]);
  });

  it("is refused for every position, and keeps the track in each path", async () => {
    expect(
      await duplicate({ type: "clip", id: "take", toPath: "[5|1],[9|1]" }),
    ).toStrictEqual([
      { path: "t0[5|1]", ok: false, detail: RECORDING },
      { path: "t0[9|1]", ok: false, detail: RECORDING },
    ]);
    expect(lane.clips()).toStrictEqual([]);
  });

  it("is refused with a sourceStart or an arrangementLength too", async () => {
    await expect(
      duplicate({
        type: "clip",
        id: "take",
        toPath: "t0[5|1]",
        sourceStart: "2|1",
        arrangementLength: "1bar",
      }),
    ).rejects.toThrow(RECORDING);
    expect(lane.clips()).toStrictEqual([]);
  });

  it("is refused on a take lane, without making one", async () => {
    const track = registerTakeLaneTrack({ hasMidiInput: isMidi });

    await expect(
      duplicate({ type: "clip", id: "take", toPath: "t0/l0[5|1]" }),
    ).rejects.toThrow(RECORDING);
    expect(track.call).not.toHaveBeenCalledWith("create_take_lane");
  });

  it("is refused in a slot, without making scenes to reach it", async () => {
    await expect(
      duplicate({ type: "clip", id: "take", toPath: "t0/s6" }),
    ).rejects.toThrow(RECORDING);
    expect(liveSet.call).not.toHaveBeenCalled();
    expect(takeSlot.call).not.toHaveBeenCalled();
  });

  it("says a scene past the cap can't be reached", async () => {
    await expect(
      duplicate({ type: "clip", id: "take", toPath: "t0/s1000" }),
    ).rejects.toThrow('scene "s1000" is out of range');
  });

  it("doesn't stop the call's other clip from landing", async () => {
    expect(
      await duplicate({
        type: "clip",
        id: "done,take",
        toPath: "t0[5|1],t0[5|1]",
      }),
    ).toStrictEqual([
      { id: "copy-0-0", path: "t0[5|1]" },
      { path: "t0[5|1]", ok: false, detail: RECORDING },
    ]);
    expect(
      await duplicate({ type: "clip", id: "take,done", toPath: "t0/s2,t0/s2" }),
    ).toStrictEqual([
      { path: "t0/s2", ok: false, detail: RECORDING },
      { id: "copy-of-done", path: "t0/s2" },
    ]);
  });

  it("gives the reason trying again won't fix first", async () => {
    registerMockObject("other-type", {
      path: livePath.track(1),
      properties: { has_midi_input: 1 - isMidi },
    });

    const wrongType = expect.stringContaining("needs a");

    expect(
      await duplicate({
        type: "clip",
        id: "take",
        toPath: "t1/s0,t0/s2",
      }),
    ).toStrictEqual([
      { path: "t1/s0", ok: false, detail: wrongType },
      { path: "t0/s2", ok: false, detail: RECORDING },
    ]);
    expect(
      await duplicate({
        type: "clip",
        id: "take",
        toPath: "t1[5|1],t0[5|1]",
      }),
    ).toStrictEqual([
      { path: "t1[5|1]", ok: false, detail: wrongType },
      { path: "t0[5|1]", ok: false, detail: RECORDING },
    ]);
  });

  it("says a clip that can't be re-created can't go to a take lane", async () => {
    registerTakeLaneTrack({ hasMidiInput: isMidi });
    registerSessionClip("take", 0, isMidi, {
      is_recording: 1,
      file_path: undefined,
    });

    if (isMidi === 1) {
      setMidiClipType(
        lookupMockObject("take") as RegisteredMockObject,
        "step-sequencer",
      );
    }

    await expect(
      duplicate({ type: "clip", id: "take", toPath: "t0/l0[5|1]" }),
    ).rejects.toThrow(
      isMidi === 1 ? "it's a step sequencer clip" : "no sample file",
    );
  });

  it("keeps a frozen track's own reason", async () => {
    lane.track.properties.is_frozen = 1;

    expect(
      await duplicate({ type: "clip", id: "take", toPath: "t0/s2,t0/s3" }),
    ).toStrictEqual([
      {
        path: "t0/s2",
        ok: false,
        detail: expect.stringContaining("frozen"),
      },
      {
        path: "t0/s3",
        ok: false,
        detail: expect.stringContaining("frozen"),
      },
    ]);
    await expect(
      duplicate({ type: "clip", id: "take", toPath: "t0[5|1]" }),
    ).rejects.toThrow("frozen");
  });
});
