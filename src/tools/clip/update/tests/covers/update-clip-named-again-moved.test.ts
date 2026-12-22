// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A clip named twice is moved as its last mention asks. The first mention says
// so, even though the clip it was named for is gone by the end of the call.

import { describe, expect, it } from "vitest";
import { updateClip } from "#src/tools/clip/update/update-clip.ts";
import { setUpLane } from "../move-order/lane-with-clips-test-helpers.ts";

describe("updateClip - a clip named twice and moved", () => {
  it("says the first mention was named again, not that it was overwritten", async () => {
    setUpLane([{ id: "100", start: 0, length: 16 }]);

    const result = await updateClip({
      id: "100,100",
      arrangementStart: "5|1,13|1",
    });

    expect(result).toStrictEqual([
      { id: "100", detail: "named again as id 100 later in this call" },
      { id: "copy-1", path: "t0[13|1]" },
    ]);
  });
});
