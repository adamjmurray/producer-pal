// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// The order a call's moves run in, and what it hands the executor, when the
// graph has little or nothing in it.

import { beforeEach, describe, expect, it } from "vitest";
import {
  type ClipMoves,
  orderArrangementMoves,
} from "#src/tools/clip/update/helpers/arrangement/update-clip-move-order.ts";
import { newClipReasons } from "#src/tools/clip/update/helpers/entries/clip-reasons.ts";
import { joinedClipReason } from "#src/tools/clip/update/helpers/update-clip-test-helpers.ts";
import { clearMockRegistry } from "#src/test/mocks/mock-registry.ts";
import { registerRow } from "./move-order-test-helpers.ts";

/**
 * Where each clip is headed, by clip id.
 * @param startBeatsById - The start each clip moves to
 * @returns The moves argument
 */
function movesTo(startBeatsById: Record<string, number>): ClipMoves {
  return {
    startBeatsFor: (clip) => startBeatsById[clip.id] ?? null,
    lengthBeatsFor: () => null,
  };
}

describe("orderArrangementMoves with nothing in anyone's way", () => {
  beforeEach(() => {
    clearMockRegistry();
  });

  it("says no move frees a span when one clip is updated", () => {
    const clips = registerRow([{ id: "113", start: 0, end: 16 }]);

    expect(
      orderArrangementMoves(clips, movesTo({ "113": 32 }), newClipReasons())
        .vacates,
    ).toStrictEqual([false]);
  });

  it("says no move frees a span when no move is in another's way", () => {
    const clips = registerRow([
      { id: "113", start: 0, end: 16 },
      { id: "114", start: 64, end: 80 },
    ]);

    const ordered = orderArrangementMoves(
      clips,
      movesTo({ "113": 32 }),
      newClipReasons(),
    );

    expect(ordered.order).toStrictEqual([0, 1]);
    expect(ordered.vacates).toStrictEqual([false, false]);
  });

  // Held back by a clip it must follow, a clip that moves nowhere still gets a
  // reason that doesn't read like a move it never made.
  it("names the blocker for a clip that moves nowhere but must follow a blocked one", () => {
    const clips = registerRow([
      { id: "113", start: 0, end: 16 },
      { id: "114", start: 16, end: 32 },
      { id: "115", start: 64, end: 80 },
    ]);
    const reasons = newClipReasons();

    // 113 lands on 114, which stays, so it is blocked; 115 must follow it.
    const ordered = orderArrangementMoves(
      clips,
      movesTo({ "113": 8 }),
      reasons,
      [new Set(), new Set(), new Set([0])],
    );

    expect(ordered.blockedIds).toStrictEqual(new Set(["113", "115"]));
    expect(joinedClipReason(reasons, "115")).toContain(
      "not moved: it lands over part of where clip t0[1|1] (id 113) is going",
    );
  });
});
