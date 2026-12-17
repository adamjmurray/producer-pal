// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { durationTransforms, durationValue } from "../duration-transforms.ts";

describe("durationTransforms", () => {
  it("finds both spellings and skips other lines", () => {
    expect(
      durationTransforms(
        "v80\nC1: duration = n/8\n\nn/16\nduration += rand(-n/16, 0)\n1bar-n/16",
      ),
    ).toStrictEqual([
      "C1: duration = n/8",
      "n/16",
      "duration += rand(-n/16, 0)",
      "1bar-n/16",
    ]);
  });

  it("skips a line that doesn't parse", () => {
    expect(durationTransforms("duration = = n/4")).toStrictEqual([]);
  });
});

describe("durationValue", () => {
  it("strips the selector and the assignment", () => {
    expect(durationValue("C1 2|3-<2|5: duration = n/4")).toBe("n/4");
    expect(durationValue("duration *= 0.5")).toBe("0.5");
    expect(durationValue("n/4")).toBe("n/4");
  });
});
