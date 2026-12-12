// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from "vitest";
import { newClipReasons } from "../../entries/clip-reasons.ts";
import { noteRegionReadBack } from "../region-read-back.ts";

const METER = { timeSigNumerator: 4, timeSigDenominator: 4 };

describe("noteRegionReadBack", () => {
  it("asks Live nothing when the call asked for no region", () => {
    const getProperty = vi.fn();
    const clip = { id: "c", getProperty } as unknown as LiveAPI;
    const reasons = newClipReasons();

    noteRegionReadBack(
      clip,
      reasons,
      { startBeats: null, lengthBeats: null },
      METER,
      false,
    );

    expect(getProperty).not.toHaveBeenCalled();
  });
});
