// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { type HeapSample, liveHeapReport } from "../live-heap-report.ts";

function sample(
  file: string,
  setOpens: number,
  v8Mb: number,
  pid = 1,
): HeapSample {
  return {
    file,
    test: `${file} #${setOpens}`,
    setOpens,
    v8Mb,
    liveMb: 900,
    pid,
  };
}

describe("liveHeapReport", () => {
  it("says when nothing was recorded", () => {
    expect(liveHeapReport([])).toContain("nothing was recorded");
  });

  it("ranks files by growth beyond the run's average", () => {
    const report = liveHeapReport([
      sample("a", 1, 100),
      sample("a", 2, 101),
      sample("b", 1, 102),
      sample("b", 2, 103),
      sample("c", 1, 113),
    ]);

    // 13 MB over 4 opens; the run's first open has nothing to compare with
    expect(report).toContain("grew 3.25 MB per Set opened (4 opened)");
    expect(report.split("\n").slice(-3)).toStrictEqual([
      "     6.8     10.0        1  c",
      "    -2.3      1.0        1  a",
      "    -4.5      2.0        2  b",
    ]);
  });

  it("doesn't count a relaunched Live's smaller heap as growth", () => {
    const report = liveHeapReport([
      sample("a", 1, 100),
      sample("a", 2, 102),
      sample("a", 3, 50, 2),
      sample("a", 4, 52, 2),
    ]);

    expect(report).toContain("grew 2.00 MB per Set opened (2 opened)");
    expect(report).toContain("Live 1: V8 heap 100 -> 102 MB");
    expect(report).toContain("Live 2: V8 heap 50 -> 52 MB");
  });

  it("copes with files that open no Set", () => {
    const report = liveHeapReport([sample("a", 0, 100), sample("a", 0, 104)]);

    expect(report).toContain("(0 opened)");
    expect(report).toContain("     4.0      4.0        0  a");
  });
});
