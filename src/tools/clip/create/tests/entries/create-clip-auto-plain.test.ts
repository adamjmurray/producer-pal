// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// `auto: "play-clip"` fires the new clip as it is, while loops play: only
// `play-clip-synced` waits for a loop start and borrows its launch grid.

import { describe, expect, it, vi } from "vitest";
import { createClip } from "#src/tools/clip/create/create-clip.ts";
import { setupSyncedWorld } from "#src/tools/session/tests/synced/synced-launch-test-helpers.ts";

vi.mock(import("#src/tools/session/select.ts"), () => ({
  select: vi.fn(),
}));

describe("createClip auto: play-clip", () => {
  it("fires the new clip with no launch grid of its own, over a playing loop", async () => {
    const { log } = setupSyncedWorld({
      songTime: 3,
      loops: [{ track: 0, length: 8, position: 3 }],
      fires: [{ track: 1, scene: 0, creating: true }],
    });

    await createClip({ path: "t1/s0", auto: "play-clip" });

    expect(log).toStrictEqual(["fire t1/s0"]);
  });
});
