// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { applyAudioClipWarping } from "#src/tools/clip/helpers/audio-clip-warping.ts";
import { clipReading } from "./audio-clip-reading-test-helpers.ts";

describe("applyAudioClipWarping", () => {
  it("turns warping off and restates the end marker as the sample's seconds", () => {
    const clip = clipReading({
      warping: 1,
      sample_length: 96000,
      sample_rate: 48000,
    });

    applyAudioClipWarping(clip, false);

    expect(clip.set).toHaveBeenNthCalledWith(1, "warping", 0);
    expect(clip.set).toHaveBeenNthCalledWith(2, "end_marker", 2);
  });

  it("leaves the end marker alone when the sample's length can't be told", () => {
    const clip = clipReading({
      warping: 1,
      sample_length: 0,
      sample_rate: 48000,
    });

    applyAudioClipWarping(clip, false);

    expect(clip.set).toHaveBeenCalledTimes(1);
    expect(clip.set).toHaveBeenCalledWith("warping", 0);
  });

  it("leaves the end marker alone when the sample rate is unavailable", () => {
    const clip = clipReading({
      warping: 1,
      sample_length: 96000,
      sample_rate: 0,
    });

    applyAudioClipWarping(clip, false);

    expect(clip.set).toHaveBeenCalledTimes(1);
  });

  it("does nothing to a clip that is already unwarped", () => {
    const clip = clipReading({
      warping: 0,
      sample_length: 96000,
      sample_rate: 48000,
    });

    applyAudioClipWarping(clip, false);

    expect(clip.set).not.toHaveBeenCalled();
  });

  it("turns warping on without restating the region", () => {
    const clip = clipReading({ warping: 0 });

    applyAudioClipWarping(clip, true);

    expect(clip.set).toHaveBeenCalledTimes(1);
    expect(clip.set).toHaveBeenCalledWith("warping", 1);
  });

  it.each([null, undefined])(
    "leaves the warp state alone for %s",
    (warping) => {
      const clip = clipReading({ warping: 1 });

      applyAudioClipWarping(clip, warping);

      expect(clip.set).not.toHaveBeenCalled();
    },
  );
});
