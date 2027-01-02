// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// A scene holding a clip that is still recording: a copy to the arrangement
// leaves that clip out, and a session copy says why Live made none.

import { beforeEach, describe, expect, it } from "vitest";
import "../duplicate-mocks-test-helpers.ts";
import { duplicate } from "#src/tools/actions/duplicate/duplicate.ts";
import {
  createStandardMidiClipMock,
  registerClipSlot,
  type RegisteredMockObject,
  setupArrangementSceneMocks,
} from "#src/tools/actions/duplicate/helpers/duplicate-test-helpers.ts";
import {
  copySceneTo,
  failCopy,
  type LiveLane,
  registerLiveLane,
} from "../clip/overwrites/duplicate-live-lane-test-helpers.ts";

/** What Live reports as the length of a session clip that is recording. */
const RECORDING_BEATS = 63_072_000;

const T1_LEFT_OUT = "the clip at t1/s0 was not copied: it is still recording";

/**
 * Put a recording clip in the scene.
 * @param trackIndex - Its track
 * @param isMidi - 1 for MIDI, 0 for audio
 */
function registerTake(trackIndex: number, isMidi = 1): void {
  registerClipSlot(trackIndex, 0, true, {
    ...createStandardMidiClipMock({ length: RECORDING_BEATS }),
    is_midi_clip: isMidi,
    is_audio_clip: 1 - isMidi,
    is_recording: 1,
  });
}

/**
 * Put a finished 8-beat clip on t0, in the scene.
 * @returns The clip
 */
function registerDone(): RegisteredMockObject {
  return registerClipSlot(0, 0, true, createStandardMidiClipMock());
}

describe("a scene with a recording clip, copied to the arrangement", () => {
  let lanes: LiveLane[];
  let liveSet: RegisteredMockObject;

  beforeEach(() => {
    liveSet = setupArrangementSceneMocks(2);
    liveSet.properties.signature_numerator = 4;
    liveSet.properties.signature_denominator = 4;
    lanes = [0, 1].map((trackIndex) => registerLiveLane({ trackIndex }));
  });

  it.each([
    ["MIDI", 1],
    ["audio", 0],
  ])("copies the others and names the %s one", async (_type, isMidi) => {
    registerDone();
    registerTake(1, isMidi);

    expect(await copySceneTo("[5|1]")).toStrictEqual({
      clips: [{ id: "copy-0-0", path: "t0[5|1]" }],
      detail: T1_LEFT_OUT,
    });
    expect(lanes[1]?.clips()).toStrictEqual([]);
  });

  it("leaves it out with an arrangementLength too", async () => {
    registerDone();
    registerTake(1);

    expect(
      await duplicate({
        type: "scene",
        id: "scene1",
        toPath: "[5|1]",
        arrangementLength: "2bar",
      }),
    ).toStrictEqual({
      clips: [{ id: "copy-0-0", path: "t0[5|1]" }],
      detail: T1_LEFT_OUT,
    });
  });

  it("lays copies end to end by the length of the others", async () => {
    registerDone();
    registerTake(1);

    expect(
      await duplicate({
        type: "scene",
        id: "scene1",
        toPath: "[1|1]",
        count: 2,
      }),
    ).toStrictEqual([
      { clips: [{ id: "copy-0-0", path: "t0[1|1]" }], detail: T1_LEFT_OUT },
      { clips: [{ id: "copy-0-1", path: "t0[3|1]" }], detail: T1_LEFT_OUT },
    ]);
  });

  it("is a skip for every position when nothing else can be copied", async () => {
    registerClipSlot(0, 0, false);
    registerTake(1);

    const detail =
      "no clip landed: the clip at t1/s0 is still recording; try again once it stops";

    expect(await copySceneTo("[5|1],[9|1]")).toStrictEqual([
      { path: "[5|1]", ok: false, detail },
      { path: "[9|1]", ok: false, detail },
    ]);
    await expect(copySceneTo("[5|1]")).rejects.toThrow(detail);
  });

  it("names every clip that is recording", async () => {
    registerTake(0);
    registerTake(1);

    await expect(copySceneTo("[5|1]")).rejects.toThrow(
      "no clip landed: the 2 clips (t0/s0, t1/s0) are still recording; try again once they stop",
    );
  });

  it("still says it was left out when the other clip fails", async () => {
    registerDone();
    registerTake(1);
    failCopy(lanes[0] as LiveLane, 1);

    await expect(copySceneTo("[5|1]")).rejects.toThrow(
      `no clip landed: on t0: Live is unhappy; ${T1_LEFT_OUT}`,
    );
  });

  it("copies no clips withoutClips, as ever", async () => {
    registerTake(1);

    expect(
      await duplicate({
        type: "scene",
        id: "scene1",
        toPath: "[5|1]",
        withoutClips: true,
      }),
    ).toStrictEqual({ clips: [] });
  });
});

describe("a scene with a recording clip, copied in the session", () => {
  let liveSet: RegisteredMockObject;

  beforeEach(() => {
    liveSet = setupArrangementSceneMocks(2);
    liveSet.methods.duplicate_scene = () => null;
    registerDone();
    registerClipSlot(1, 0, false);
  });

  const copyScene = (): ReturnType<typeof duplicate> =>
    duplicate({ type: "scene", id: "scene1" });

  it("names the clip when Live makes no copy", async () => {
    registerTake(1);

    await expect(copyScene()).rejects.toThrow(
      "Live can't copy s0 while the clip at t1/s0 is still recording; try again once it stops",
    );
  });

  it("says only that there is no copy when nothing records", async () => {
    await expect(copyScene()).rejects.toThrow("Live made no copy of s0");
  });

  it("keeps Live's own message when it threw", async () => {
    registerTake(1);

    liveSet.methods.duplicate_scene = () => {
      throw new Error("Live is unhappy");
    };

    await expect(copyScene()).rejects.toThrow(/^Live is unhappy$/);
  });

  it("doesn't look for one when the copy is made", async () => {
    setupArrangementSceneMocks(1);

    const clip = registerDone();

    expect(await copyScene()).toStrictEqual(
      expect.objectContaining({ path: "s1" }),
    );
    expect(clip.get).not.toHaveBeenCalledWith("is_recording");
  });
});
