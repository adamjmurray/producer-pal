// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  createdClipLength,
  firstStartProblem,
  startPastEndProblem,
} from "#src/tools/clip/create/helpers/created-clip-result.ts";

describe("createdClipLength", () => {
  it.each([
    ["no start", 8, null, 8],
    ["a start inside the region", 8, 2, 6],
    ["a start at the end, which leaves no length", 8, 8, 8],
    ["a start past the end", 8, 12, 8],
    ["a start before 1|1", 8, -4, 12],
  ])("for %s", (_label, clipLength, startBeats, expected) => {
    expect(createdClipLength(clipLength, startBeats)).toBe(expected);
  });
});

describe("startPastEndProblem", () => {
  it("is null with no start, or a start before the end", () => {
    expect(startPastEndProblem(null, 8, 4, 4)).toBeNull();
    expect(startPastEndProblem(4, 8, 4, 4)).toBeNull();
  });

  it("says where the start and the end are when the start isn't before the end", () => {
    const why =
      'start "3|1" is not before the clip\'s end at 3|1: send a length too, or an earlier start';

    expect(startPastEndProblem(8, 8, 4, 4)).toBe(why);
    expect(startPastEndProblem(12, 8, 4, 4)).toBe(
      'start "4|1" is not before the clip\'s end at 3|1: send a length too, or an earlier start',
    );
  });
});

describe("firstStartProblem", () => {
  it.each([
    ["none sent", null, true, 8, null],
    ["a clip that doesn't loop", 2, false, 8, "set looping: true to use it"],
    ["a clip with looping unset", 2, null, 8, "set looping: true to use it"],
    ["one before the end", 2, true, 8, null],
    ["one at the end", 8, true, 8, "past the clip's content end"],
  ])("for %s", (_label, firstStart, looping, end, expected) => {
    expect(firstStartProblem(firstStart, looping, end)).toBe(expected);
  });
});
