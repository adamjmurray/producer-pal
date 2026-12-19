// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A warp marker operation that can't run writes nothing, and none of the warp
// params sent with it stand in for work that landed: a call with only those is
// a skip that says why.

import { beforeEach, describe, expect, it } from "vitest";
import {
  setupAudioClipMock,
  setupUpdateClipMocks,
} from "#src/tools/clip/update/helpers/update-clip-test-helpers.ts";
import { updateClip } from "#src/tools/clip/update/update-clip.ts";

describe("updateClip - warp params of an operation that can't run", () => {
  beforeEach(() => {
    setupAudioClipMock(setupUpdateClipMocks().clip456, {
      file_path: "/audio/test.wav",
    });
  });

  it.each([
    [
      { warpOp: "add", warpSampleTime: 1 },
      "warpOp ignored: add needs warpBeatTime",
    ],
    [
      { warpOp: "move", warpBeatTime: 2 },
      "warpOp ignored: move needs warpDistance",
    ],
    [
      { warpOp: "move", warpDistance: 1 },
      "warpOp ignored: move needs warpBeatTime",
    ],
  ])("skips the clip for %j", async (args, why) => {
    await expect(updateClip({ id: "456", ...args })).rejects.toThrow(why);
  });
});
