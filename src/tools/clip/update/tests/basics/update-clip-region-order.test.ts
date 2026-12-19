// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A looping clip's region is written so Live never holds an end before its
// start: a region that shrinks moves the start first, one that grows the end.

import { describe, expect, it } from "vitest";
import {
  setupMidiClipMock,
  setupUpdateClipMocks,
} from "#src/tools/clip/update/helpers/update-clip-test-helpers.ts";
import { updateClip } from "#src/tools/clip/update/update-clip.ts";

describe("updateClip - the order a looping region is written in", () => {
  it.each([
    ["shrinks", "1bar", ["loop_start", "start_marker", "loop_end"]],
    ["grows", "3bar", ["loop_end", "loop_start", "start_marker"]],
  ])("when the region %s", async (_change, length, order) => {
    const mocks = setupUpdateClipMocks();

    // A looping clip whose region is 2 bars.
    setupMidiClipMock(mocks.clip123, {
      looping: 1,
      loop_start: 0,
      loop_end: 8,
      start_marker: 0,
      end_marker: 8,
      length: 8,
    });

    await updateClip({ id: "123", start: "1|1", length });

    expect(
      mocks.clip123.set.mock.calls.map(([property]) => property),
    ).toStrictEqual(order);
  });
});
