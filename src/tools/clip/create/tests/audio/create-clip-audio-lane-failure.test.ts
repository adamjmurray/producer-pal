// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from "vitest";
import { registerTakeLaneTrack } from "#src/tools/shared/arrangement/tests/helpers/take-lane-test-helpers.ts";
import { createClip } from "../../create-clip.ts";
import { registerLiveSetInFourFour } from "../create-clip-test-helpers.ts";

vi.mock(import("#src/shared/max/v8-max-console.ts"), () => ({
  maxError: vi.fn(),
  maxLog: vi.fn(),
  emitWarning: vi.fn(),
}));

describe("createClip - an audio clip Live won't make on a take lane", () => {
  it("names the lane in the failure", async () => {
    registerLiveSetInFourFour();
    registerTakeLaneTrack({
      initialLanes: 2,
      hasMidiInput: 0,
      clipCreationFails: true,
    });
    registerTakeLaneTrack({ trackIndex: 1, hasMidiInput: 0 });

    const result = (await createClip({
      path: "t0/l1[1|1],t1[1|1]",
      sampleFile: "/samples/loop.wav",
    })) as Array<{ ok?: false; detail?: string }>;

    expect(result[0]).toStrictEqual({
      path: "t0/l1[1|1]",
      ok: false,
      detail:
        'Live created no clip at t0/l1[1|1] from sampleFile "/samples/loop.wav"',
    });
  });
});
