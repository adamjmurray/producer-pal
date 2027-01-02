// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import {
  isUnfinishedTake,
  noCopyReason,
  recordingBlocker,
  recordingClipsLeftOut,
  recordingSlotBlocker,
  stillRecording,
} from "#src/tools/shared/clip/slot-contents/recording-clip.ts";

/**
 * @param id - The clip's id
 * @param recording - What Live answers for `is_recording`
 * @returns The clip
 */
function clipOf(id: string, recording?: number): LiveAPI {
  registerMockObject(id, {
    type: "Clip",
    properties: recording == null ? {} : { is_recording: recording },
  });

  return LiveAPI.from(id);
}

describe("recording clips", () => {
  it("only blocks a clip Live says is recording", () => {
    expect(isUnfinishedTake(clipOf("take", 1))).toBe(true);
    expect(recordingBlocker(clipOf("take", 1))).toBe(
      "the clip is still recording; try again once it stops",
    );
    expect(recordingBlocker(clipOf("done", 0))).toBeNull();
    expect(recordingBlocker(clipOf("default"))).toBeNull();
  });

  it("doesn't block a finished clip that is being overdubbed", () => {
    registerMockObject("overdub", {
      type: "Clip",
      properties: { is_recording: 1, is_overdubbing: 1 },
    });
    registerMockObject("take", {
      type: "Clip",
      properties: { is_recording: 1, is_overdubbing: 0 },
    });

    expect(recordingBlocker(LiveAPI.from("overdub"))).toBeNull();
    expect(isUnfinishedTake(LiveAPI.from("take"))).toBe(true);
  });

  it("gives a scene that can't be reached as the reason, not the take", () => {
    const pastCap =
      'scene "s1000" is out of range: scenes auto-create only through "s999"';

    expect(recordingSlotBlocker(clipOf("take", 1), 1000)).toBe(pastCap);
    expect(recordingSlotBlocker(clipOf("take", 1), 999)).toBe(
      "the clip is still recording; try again once it stops",
    );
    // A finished clip's write finds the cap itself.
    expect(recordingSlotBlocker(clipOf("done", 0), 1000)).toBeNull();
  });

  it("names one clip, or several", () => {
    expect(stillRecording(["t0/s0"])).toBe(
      "the clip at t0/s0 is still recording; try again once it stops",
    );
    expect(stillRecording(["t0/s0", "t1/s0"])).toBe(
      "the 2 clips (t0/s0, t1/s0) are still recording; try again once they stop",
    );
    expect(recordingClipsLeftOut([])).toBeUndefined();
    expect(recordingClipsLeftOut(["t0/s0"])).toBe(
      "the clip at t0/s0 was not copied: it is still recording",
    );
    expect(recordingClipsLeftOut(["t0/s0", "t1/s0"])).toBe(
      "the 2 clips (t0/s0, t1/s0) were not copied: they are still recording",
    );
  });

  it("blames a missing copy on the recording clips alone", () => {
    const take = { path: "t0/s0", clip: clipOf("take", 1) };
    const done = { path: "t0/s1", clip: clipOf("done", 0) };

    expect(noCopyReason("t0", [done, take])).toBe(
      "Live can't copy t0 while the clip at t0/s0 is still recording; try again once it stops",
    );
    expect(noCopyReason("t0", [done])).toBe("Live made no copy of t0");
  });
});
