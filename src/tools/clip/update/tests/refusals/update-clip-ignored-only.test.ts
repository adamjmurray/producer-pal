// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import {
  setupAudioClipMock,
  setupMidiClipMock,
  setupUpdateClipMocks,
  type UpdateClipMocks,
} from "#src/tools/clip/update/helpers/update-clip-test-helpers.ts";
import { updateClip } from "#src/tools/clip/update/update-clip.ts";

// A param the clip can't use counts as no work: a call with nothing else for
// the clip to do is refused with the reason, not answered as an update.
describe("updateClip - only params the clip ignores", () => {
  let mocks: UpdateClipMocks;

  beforeEach(() => {
    mocks = setupUpdateClipMocks();
  });

  it.each([
    ["preTransforms", { preTransforms: "1|1-1|4: velocity = 0" }],
    ["notes", { notes: "C3 1|1" }],
    ["quantize", { quantize: 1 }],
    ["duplicateLoop", { duplicateLoop: true }],
  ])("refuses %s on an audio clip", async (param, args) => {
    setupAudioClipMock(mocks.clip123, { length: 8 });

    await expect(updateClip({ id: "123", ...args })).rejects.toThrow(
      `${param} ignored: the clip is audio`,
    );
    expect(mocks.clip123.set).not.toHaveBeenCalled();
  });

  it("refuses firstStart on a clip that doesn't loop", async () => {
    setupMidiClipMock(mocks.clip123, { looping: 0 });

    await expect(updateClip({ id: "123", firstStart: "2|1" })).rejects.toThrow(
      "firstStart ignored: the clip is not looping",
    );
  });

  it("says looping forces warping on only when warping: false was sent with it", async () => {
    setupAudioClipMock(mocks.clip123, { looping: 0, length: 8 });

    expect(await updateClip({ id: "123", looping: true })).toStrictEqual({
      id: "123",
      path: "t0/s0",
    });
    expect(
      await updateClip({ id: "123", looping: true, warping: false }),
    ).toStrictEqual({
      id: "123",
      path: "t0/s0",
      detail: "warping ignored: looping forces warping on",
    });
  });
});
