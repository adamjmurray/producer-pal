// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A batch resolves each destination track once, but a held object follows its
// own object, not its index: a track inserted ahead of it shifts its path, and
// it must not be taken for the track at the index the clip was sent to.

import { describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import { destinationTrack } from "#src/tools/clip/update/helpers/slot-move/clip-slot-move.ts";

describe("destinationTrack", () => {
  it("builds the track at the index once, and hands it back after", () => {
    registerMockObject("t1", { path: livePath.track(1), type: "Track" });

    const tracks = new Map<number, LiveAPI>();
    const first = destinationTrack(1, tracks);

    expect(first.path).toBe("live_set tracks 1");
    expect(tracks.get(1)).toBe(first);
    expect(destinationTrack(1, tracks)).toBe(first);
  });

  it("rebuilds a held track whose path moved on from the index", () => {
    registerMockObject("t1", { path: livePath.track(1), type: "Track" });
    registerMockObject("t2", { path: livePath.track(2), type: "Track" });

    // The track that was at index 1 is now at 2.
    const held = LiveAPI.from(livePath.track(2));
    const tracks = new Map([[1, held]]);
    const track = destinationTrack(1, tracks);

    expect(track).not.toBe(held);
    expect(track.path).toBe("live_set tracks 1");
    expect(tracks.get(1)).toBe(track);
  });

  it("builds the track when the batch keeps none", () => {
    registerMockObject("t1", { path: livePath.track(1), type: "Track" });

    expect(destinationTrack(1, undefined).path).toBe("live_set tracks 1");
  });
});
