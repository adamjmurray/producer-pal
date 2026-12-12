// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  createdCount,
  createdRange,
} from "#src/tools/shared/helpers/created-range.ts";

describe("createdRange", () => {
  it("spells one object by itself and a run as first-last", () => {
    expect(createdRange("s", 8, 8)).toBe("s8");
    expect(createdRange("s", 8, 9)).toBe("s8-s9");
  });
});

describe("createdCount", () => {
  it("counts the objects some ranges name in all", () => {
    expect(createdCount(["s8", "s10-s12"])).toBe(4);
    expect(createdCount([])).toBe(0);
  });

  it("reads any prefix", () => {
    expect(createdCount([createdRange("lane", 3, 5)])).toBe(3);
  });
});
