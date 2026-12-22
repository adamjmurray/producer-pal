// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// What the call says once every target has had its turn, about a clip a later
// write of the same call cleared: a skipped target between them takes no part.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockNonExistentObjects } from "#src/test/mocks/mock-registry.ts";
import { type ClipResult } from "#src/tools/clip/helpers/clip-results.ts";
import { updateClip } from "#src/tools/clip/update/update-clip.ts";
import { setUpLane } from "../move-order/lane-with-clips-test-helpers.ts";

describe("updateClip - a clip the call's own landing cleared", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("still says it was overwritten when a skipped target sits between it and the clip that landed", async () => {
    setUpLane([
      { id: "held", start: 64, length: 8 },
      { id: "mover", start: 16, length: 16 },
    ]);
    mockNonExistentObjects();

    const result = (await updateClip({
      id: "held,nope,mover",
      arrangementStart: "17|1,17|1,17|1",
    })) as ClipResult[];

    expect(result[0]).toStrictEqual({
      detail: "overwritten later in this call by t0[17|1]",
    });
    expect(result[1]).toStrictEqual({
      id: "nope",
      ok: false,
      detail: 'id "nope" does not exist',
    });
  });
});
