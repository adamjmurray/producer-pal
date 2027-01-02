// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// A session clip that is still recording can't move to another slot: nothing is
// made or deleted, and the move it was to make covers nothing.

import { beforeEach, describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  mockNonExistentObjects,
  registerMockObject,
  type RegisteredMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { updateClip } from "#src/tools/clip/update/update-clip.ts";

const NOT_MOVED =
  "not moved: the clip is still recording; try again once it stops";

describe.each([
  ["MIDI", 1],
  ["audio", 0],
])("updateClip - moving a recording %s clip", (_type, isMidi) => {
  let liveSet: RegisteredMockObject;
  let takeSlot: RegisteredMockObject;
  let doneSlot: RegisteredMockObject;
  let take: RegisteredMockObject;

  /**
   * Put a session clip on track 0.
   * @param id - The clip's id
   * @param scene - Its scene
   * @param recording - 1 while it records
   * @returns The slot and the clip
   */
  function registerSessionClip(
    id: string,
    scene: number,
    recording: number,
  ): { slot: RegisteredMockObject; clip: RegisteredMockObject } {
    const where = livePath.track(0).clipSlot(scene);

    return {
      clip: registerMockObject(id, {
        path: where.clip(),
        type: "Clip",
        properties: {
          is_midi_clip: isMidi,
          is_audio_clip: 1 - isMidi,
          is_arrangement_clip: 0,
          is_recording: recording,
        },
      }),
      slot: registerMockObject(`slot-${id}`, {
        path: where,
        properties: { has_clip: 1 },
        methods: {
          duplicate_clip_to: () => {
            registerMockObject(`moved-${id}`, {
              path: livePath.track(0).clipSlot(2).clip(),
            });

            return null;
          },
          delete_clip: () => null,
        },
      }),
    };
  }

  beforeEach(() => {
    mockNonExistentObjects();
    liveSet = registerMockObject("live_set", {
      path: livePath.liveSet,
      properties: {
        tracks: children("track0", "track1"),
        scenes: children("scene0", "scene1", "scene2"),
        signature_numerator: 4,
        signature_denominator: 4,
      },
    });
    registerMockObject("track0", {
      path: livePath.track(0),
      properties: { has_midi_input: isMidi },
    });
    registerMockObject("track1", {
      path: livePath.track(1),
      properties: { has_midi_input: 1 - isMidi },
    });
    ({ slot: takeSlot, clip: take } = registerSessionClip("10", 0, 1));
    ({ slot: doneSlot } = registerSessionClip("11", 1, 0));
    registerMockObject("empty", {
      path: livePath.track(0).clipSlot(2),
      properties: { has_clip: 0 },
    });
  });

  it("makes no scenes, no copy, and keeps the clip", async () => {
    await expect(updateClip({ id: "10", toPath: "t0/s8" })).rejects.toThrow(
      NOT_MOVED,
    );
    expect(liveSet.call).not.toHaveBeenCalled();
    expect(takeSlot.call).not.toHaveBeenCalled();
  });

  it("still does what else the call asked of the clip", async () => {
    expect(
      await updateClip({ id: "10", toPath: "t0/s2", name: "Take" }),
    ).toStrictEqual({ id: "10", path: "t0/s0", detail: NOT_MOVED });
    expect(take.set).toHaveBeenCalledWith("name", "Take");
    expect(takeSlot.call).not.toHaveBeenCalled();
  });

  it("gives the reason trying again won't fix first", async () => {
    await expect(updateClip({ id: "10", toPath: "t1/s0" })).rejects.toThrow(
      "needs a",
    );
  });

  it("says a scene past the cap can't be reached", async () => {
    await expect(updateClip({ id: "10", toPath: "t0/s1000" })).rejects.toThrow(
      'not moved: scene "s1000" is out of range',
    );
  });

  it("is no failure when the clip stays in its own slot", async () => {
    expect(await updateClip({ id: "10", toPath: "t0/s0" })).toStrictEqual({
      id: "10",
      path: "t0/s0",
    });
  });

  it("leaves an earlier move to the same slot written", async () => {
    expect(
      await updateClip({ id: "11,10", toPath: "t0/s2,t0/s2" }),
    ).toStrictEqual([
      { id: "moved-11", path: "t0/s2" },
      { id: "10", ok: false, detail: NOT_MOVED },
    ]);
    expect(doneSlot.call).toHaveBeenCalledWith("delete_clip");
    expect(takeSlot.call).not.toHaveBeenCalled();
  });
});
