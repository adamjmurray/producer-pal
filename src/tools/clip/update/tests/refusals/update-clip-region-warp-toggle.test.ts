// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import {
  setupAudioClipMock,
  setupUpdateClipMocks,
  type UpdateClipMocks,
} from "#src/tools/clip/update/helpers/update-clip-test-helpers.ts";
import { updateClip } from "#src/tools/clip/update/update-clip.ts";

// A start at or past a looping clip's end is refused up front. On an audio
// clip, `looping: true` switches warping on, which changes what the markers
// mean, so the end the start is held against is not known yet.
describe("updateClip - a start past the end on an audio clip", () => {
  let mocks: UpdateClipMocks;

  beforeEach(() => {
    mocks = setupUpdateClipMocks();
    registerMockObject("live-set", {
      path: livePath.liveSet,
      type: "Song",
      properties: {
        tempo: 120,
        signature_numerator: 4,
        signature_denominator: 4,
      },
    });
  });

  it("refuses it on a warped clip that loops", async () => {
    setupAudioClipMock(mocks.clip123, {
      looping: 1,
      loop_start: 0,
      loop_end: 4,
      start_marker: 0,
      end_marker: 4,
    });

    await expect(updateClip({ id: "123", start: "2|1" })).rejects.toThrow(
      'start "2|1" is not before the loop end at 2|1',
    );
    expect(mocks.clip123.set).not.toHaveBeenCalled();
  });

  it("leaves it to the write when looping switches warping on, since the end is unknown", async () => {
    setupAudioClipMock(mocks.clip123, {
      warping: 0,
      looping: 0,
      start_marker: 0,
      end_marker: 2,
    });

    const result = await updateClip({
      id: "123",
      looping: true,
      start: "9|1",
    });

    // Not refused up front: the warp landed before the write refused it, and
    // the entry says so.
    expect(mocks.clip123.set).toHaveBeenCalledWith("warping", 1);
    expect(result).toStrictEqual({
      id: "123",
      path: "t0/s0",
      detail: expect.stringContaining("already changed: audio params"),
    });
  });
});
