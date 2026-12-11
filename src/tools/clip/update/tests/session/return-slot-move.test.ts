// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// An envelope clip moved to a return track's slot: a move onto its own slot
// changes nothing, and a missing return track is refused before any scene is
// made to reach it.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  clearMockRegistry,
  mockNonExistentObjects,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { type ClipResult } from "#src/tools/clip/helpers/clip-results.ts";
import { newClipReasons } from "../../helpers/entries/clip-reasons.ts";
import { handleReturnSlotMove } from "../../helpers/slot-move/return-slot-move.ts";
import { joinedClipReason } from "../../helpers/update-clip-test-helpers.ts";

/**
 * An envelope clip in return track 0's first slot.
 * @returns The clip
 */
function registerEnvelopeClip(): LiveAPI {
  clearMockRegistry();
  mockNonExistentObjects();
  registerMockObject("env-clip", {
    path: livePath.returnTrack(0).clipSlot(0).clip(),
    type: "Clip",
  });
  registerMockObject("return-0", {
    path: livePath.returnTrack(0),
    type: "Track",
  });

  return LiveAPI.from("env-clip");
}

describe("handleReturnSlotMove", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("reports a clip sent to its own slot where it is", () => {
    const clip = registerEnvelopeClip();
    const updatedClips: ClipResult[] = [];
    const reasons = newClipReasons();

    handleReturnSlotMove({
      clip,
      toSlot: { returnIndex: 0, sceneIndex: 0 },
      updatedClips,
      noteResult: null,
      reasons,
    });

    expect(updatedClips).toStrictEqual([{ id: "env-clip", path: "rt0/s0" }]);
    expect(reasons.said.size).toBe(0);
  });

  it("refuses a return track that isn't there, leaving the clip where it is", () => {
    const clip = registerEnvelopeClip();
    const updatedClips: ClipResult[] = [];
    const reasons = newClipReasons();

    handleReturnSlotMove({
      clip,
      toSlot: { returnIndex: 4, sceneIndex: 2 },
      updatedClips,
      noteResult: null,
      reasons,
    });

    expect(joinedClipReason(reasons, "env-clip")).toBe(
      "not moved: destination rt4/s2 does not exist",
    );
    expect(reasons.refused.has("env-clip")).toBe(true);
    expect(updatedClips).toStrictEqual([{ id: "env-clip", path: "rt0/s0" }]);
  });
});
