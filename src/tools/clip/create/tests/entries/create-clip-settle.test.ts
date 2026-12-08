// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// What a create call does once its clips are made: select one, launch some.

import { describe, expect, it, vi } from "vitest";
import { setupSelectMock } from "#src/test/focus-test-helpers.ts";
import { createClip } from "#src/tools/clip/create/create-clip.ts";
import { setupDualMocks } from "../create-clip-test-helpers.ts";

vi.mock(import("#src/tools/session/select.ts"), () => ({
  select: vi.fn(),
}));

describe("createClip - settling the clips it made", () => {
  const selectMockRef = setupSelectMock();

  it("focuses the arrangement clip even when a session clip is named after it", async () => {
    setupDualMocks();

    await createClip({ path: "t0[1|1],t0/s0", focus: true });

    expect(selectMockRef.get()).toHaveBeenCalledExactlyOnceWith({
      id: "arrangement_clip",
      detailView: "clip",
    });
  });

  it("launches only the session clip when an arrangement clip is named before it", async () => {
    const { clipSlot, track } = setupDualMocks();

    await createClip({ path: "t0[1|1],t0/s0", auto: "play-clip" });

    expect(clipSlot.call).toHaveBeenCalledWith("fire");
    expect(track.call).not.toHaveBeenCalledWith("fire");
  });

  it("launches a slot named twice once", async () => {
    const { clipSlot } = setupDualMocks();

    await createClip({ path: "t0/s0,t0/s0", auto: "play-clip" });

    expect(
      vi.mocked(clipSlot.call).mock.calls.filter(([m]) => m === "fire"),
    ).toHaveLength(1);
  });
});
