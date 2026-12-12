// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import { capturedWarnings } from "#src/shared/max/v8-warning-capture.ts";
import {
  clearMockRegistry,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  ARRANGEMENT_SPLIT_MODE,
  LEGACY_SPLIT_MODE,
} from "#src/tools/shared/arrangement/arrangement-splitting.ts";
import {
  warnNothingSplit,
  warnUnusedSplitPoints,
} from "#src/tools/shared/arrangement/splitting/arrangement-splitting-warnings.ts";

const MISSES = [
  { clipId: "a", clipArrangementStart: 0, clipLength: 8 },
  { clipId: "b", clipArrangementStart: 16, clipLength: 4 },
];

describe("split warnings", () => {
  beforeEach(() => {
    clearMockRegistry();
    registerMockObject("live_set", {
      path: "live_set",
      properties: { signature_numerator: 4, signature_denominator: 4 },
    });
  });

  describe("warnNothingSplit", () => {
    it("names each clip's span on the song timeline for arrangementSplit", () => {
      warnNothingSplit(MISSES, ARRANGEMENT_SPLIT_MODE);

      expect(capturedWarnings()).toStrictEqual([
        "arrangementSplit cut nothing: no split point falls inside any of the clips. Positions are on the song timeline; the clips span a (1|1 to 3|1), b (5|1 to 6|1).",
      ]);
    });

    it("names each clip's length from its own start for the deprecated split", () => {
      warnNothingSplit(MISSES, LEGACY_SPLIT_MODE);

      expect(capturedWarnings()).toStrictEqual([
        "split cut nothing: no split point falls inside any of the clips. Positions are relative to each clip's start (1|1), and must be before its end; the clips span a (1|1 to 3|1), b (1|1 to 2|1).",
      ]);
    });
  });

  describe("warnUnusedSplitPoints", () => {
    it("names every position no clip held on the song timeline", () => {
      warnUnusedSplitPoints([4, 8, 12], new Set([1]), ARRANGEMENT_SPLIT_MODE);

      expect(capturedWarnings()).toStrictEqual([
        "arrangementSplit cut nothing at 2|1, 4|1: no clip in the call spans them.",
      ]);
    });

    it("says it for a single position", () => {
      warnUnusedSplitPoints([4, 8], new Set([0]), ARRANGEMENT_SPLIT_MODE);

      expect(capturedWarnings()).toStrictEqual([
        "arrangementSplit cut nothing at 3|1: no clip in the call spans it.",
      ]);
    });

    it("says how long a clip would have to be for the deprecated split", () => {
      warnUnusedSplitPoints([4, 40], new Set([0]), LEGACY_SPLIT_MODE);

      expect(capturedWarnings()).toStrictEqual([
        "split cut nothing at 11|1: positions are relative to each clip's start, and no clip is long enough for it.",
      ]);
    });

    it("says nothing when every position was used", () => {
      warnUnusedSplitPoints([4, 8], new Set([0, 1]), ARRANGEMENT_SPLIT_MODE);

      expect(capturedWarnings()).toStrictEqual([]);
    });
  });
});
