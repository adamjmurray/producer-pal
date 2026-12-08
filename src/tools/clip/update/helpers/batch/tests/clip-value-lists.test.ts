// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  type ClipValueArgs,
  clipValuesAt,
} from "#src/tools/clip/update/helpers/batch/clip-value-lists.ts";

const MISMATCH_TAIL =
  "Comma-separated params must name the same number of entries, or one value that covers them all.";

describe("clipValuesAt", () => {
  it.each([
    ["timeSignature", "4/4,3/4,5/4", "3 time signatures"],
    ["start", "1|1,2|1,3|1", "3 positions"],
    ["length", "1,2,3", "3 lengths"],
    ["firstStart", "1|1,2|1,3|1", "3 positions"],
    ["quantizePitch", "C3,D3,E3", "3 pitchs"],
  ] as Array<[keyof ClipValueArgs, string, string]>)(
    "names %s and its entries when the list doesn't match the clips",
    (param, value, entries) => {
      expect(() => clipValuesAt({ [param]: value }, 2)).toThrow(
        `${param} names ${entries} but the call acts on 2 clips. ${MISMATCH_TAIL}`,
      );
    },
  );

  it("hands each clip its own entry", () => {
    const at = clipValuesAt({ start: "1|1,2|1", length: "1bar" }, 2);

    expect(at(0)).toStrictEqual({
      timeSignature: undefined,
      start: "1|1",
      length: "1bar",
      firstStart: undefined,
      quantizePitch: undefined,
    });
    expect(at(1).start).toBe("2|1");
    expect(at(1)).toHaveLength("1bar");
  });
});
