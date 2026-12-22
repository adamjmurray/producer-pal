// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A list beside a lone destination is checked against how the caller wrote the
// destination, so a trailing comma can't pass for one value.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { createClip } from "../../create-clip.ts";
import { twoSessionSlots } from "../notes/session-slot-test-helpers.ts";
import { setupArrangementClipMocks } from "../create-clip-test-helpers.ts";

vi.mock(import("#src/shared/max/v8-max-console.ts"), () => ({
  maxError: vi.fn(),
  maxLog: vi.fn(),
  emitWarning: vi.fn(),
}));

describe("createClip - lists beside one destination", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("names slot as the short list when slot was sent", async () => {
    twoSessionSlots();

    await expect(
      createClip({ trackIndex: 0, slot: "0/0,", name: "a,b,c" }),
    ).rejects.toThrow("slot names 1 entry but name names 3 entries");
  });

  // A comma inside a coordinate's brackets is part of the position, not a
  // second destination.
  it("reads a comma inside a path's brackets as one destination", async () => {
    const { track } = setupArrangementClipMocks({
      cuePoints: [{ id: "cue1", time: 32, name: "Chorus, A" }],
    });

    await createClip({
      path: "t0[loc:Chorus, A]",
      notes: "C3 1|1",
      name: "a,b,c",
    });

    expect(track.call).toHaveBeenCalledWith("create_midi_clip", 32, 4);
  });
});
