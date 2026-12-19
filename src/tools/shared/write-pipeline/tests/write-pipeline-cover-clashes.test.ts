// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude Code (Anthropic), Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { SAME_TIME_EPSILON } from "#src/shared/config.ts";
import { describe, expect, it } from "vitest";
import { coverClashes } from "../plans/covers.ts";
import { type Cover } from "../write-pipeline-types.ts";

const lane = (from: number, to: number, as: string): Cover => ({
  lane: "t0",
  from,
  to,
  as,
});

describe("coverClashes", () => {
  it("names a later target once though several of its covers touch", () => {
    const { replaced, shortened } = coverClashes(
      [[lane(0, 4, "a")], [lane(2, 3, "b1"), lane(3.5, 6, "b2")]],
      new Set(),
    );

    expect(replaced.size).toBe(0);
    expect(shortened.get(0)).toStrictEqual([{ index: 1, as: "b1" }]);
  });

  it("leaves out a later target that covers nothing the others didn't", () => {
    const { replaced, shortened } = coverClashes(
      [[lane(0, 4, "a")], [lane(2, 6, "b")], [lane(0, 4, "c")]],
      new Set(),
    );

    expect(replaced.get(0)).toStrictEqual([{ index: 2, as: "c" }]);
    expect(shortened.get(1)).toStrictEqual([{ index: 2, as: "c" }]);
  });
});

// A sliver no wider than SAME_TIME_EPSILON is rounding, not ground left over,
// and a cover that only reaches that far into another doesn't touch it.
describe("coverClashes at the edge of the epsilon", () => {
  it("counts a cover as replaced when only a sliver of it is left", () => {
    const { replaced, shortened } = coverClashes(
      [[lane(0, 8, "a")], [lane(SAME_TIME_EPSILON, 8, "b")]],
      new Set(),
    );

    expect(replaced.get(0)).toStrictEqual([{ index: 1, as: "b" }]);
    expect(shortened.size).toBe(0);
  });

  it("doesn't count a later cover that starts a sliver before the earlier one ends", () => {
    const { replaced, shortened } = coverClashes(
      [[lane(0, 8, "a")], [lane(8 - SAME_TIME_EPSILON, 12, "b")]],
      new Set(),
    );

    expect(replaced.size).toBe(0);
    expect(shortened.size).toBe(0);
  });

  it("doesn't count a later cover that ends a sliver after the earlier one starts", () => {
    const { replaced, shortened } = coverClashes(
      [[lane(0, 8, "a")], [lane(-4, SAME_TIME_EPSILON, "b")]],
      new Set(),
    );

    expect(replaced.size).toBe(0);
    expect(shortened.size).toBe(0);
  });
});
