// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A move on the clip's own lane that lands partly on the span it leaves trims
// the source on the way, which is no news. A neighbor it clears is.

import { describe, expect, it } from "vitest";
import { type ClipResult } from "#src/tools/clip/helpers/clip-results.ts";
import { updateClip } from "#src/tools/clip/update/update-clip.ts";
import { setUpLane } from "./lane-with-clips-test-helpers.ts";

describe("updateClip - an arrangement move that lands on its own span", () => {
  it("says nothing of the source it trims on the way", async () => {
    setUpLane([{ id: "100", start: 0, length: 16 }]);

    const result = (await updateClip({
      id: "100",
      arrangementStart: "3|1",
    })) as ClipResult;

    expect(result.path).toBe("t0[3|1]");
    expect(result).not.toHaveProperty("detail");
  });

  it("names a neighbor the landing clears, and not the source", async () => {
    setUpLane([
      { id: "100", start: 0, length: 16 },
      { id: "101", start: 20, length: 8 },
    ]);

    const result = (await updateClip({
      id: "100",
      arrangementStart: "5|1",
    })) as ClipResult;

    expect(result.path).toBe("t0[5|1]");
    expect(result.detail).toBe("overwrote the clip at t0[6|1]");
  });
});
