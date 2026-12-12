// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from "vitest";
import { createClip } from "../../create-clip.ts";
import { setupSessionAudioClipMocks } from "../create-clip-test-helpers.ts";

vi.mock(import("#src/shared/max/v8-max-console.ts"), () => ({
  maxError: vi.fn(),
  maxLog: vi.fn(),
  emitWarning: vi.fn(),
}));

describe("createClip - transforms beside an audio clip", () => {
  // An audio clip runs no transform, so one it couldn't read is no reason to
  // refuse the clip.
  it("makes the clip when the transform can't be read", async () => {
    const { clipSlot } = setupSessionAudioClipMocks();

    const result = await createClip({
      slot: "0/0",
      sampleFile: "/path/to/audio.wav",
      transforms: "velocity += (((",
    });

    expect(result).toStrictEqual({
      id: "audio_clip_0_0",
      path: "t0/s0",
      length: "2bar",
      warping: true,
      detail: "transforms ignored: the clip is audio",
    });
    expect(result).not.toHaveProperty("ok");
    expect(clipSlot.call).toHaveBeenCalledWith(
      "create_audio_clip",
      "/path/to/audio.wav",
    );
  });
});
