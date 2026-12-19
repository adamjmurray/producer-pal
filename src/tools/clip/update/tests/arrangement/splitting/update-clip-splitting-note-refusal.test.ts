// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A cut can't be undone, so a note edit one of the clips to be cut can't read
// refuses the whole call. Without a split the same clip is only skipped.

import { beforeEach, describe, expect, it } from "vitest";
import {
  expectClipUntouched,
  mockMergeNoteTracking,
  note,
  setupMidiClipMock,
  setupUpdateClipMocks,
  type UpdateClipMocks,
} from "#src/tools/clip/update/helpers/update-clip-test-helpers.ts";
import { updateClip } from "#src/tools/clip/update/update-clip.ts";

describe("updateClip - a note edit one clip can't read, with and without a split", () => {
  let mocks: UpdateClipMocks;

  // 1|5 is the next bar's downbeat in 4/4, so the range is a point there; in
  // 3/4 it lands past 2|1 and the range runs backwards.
  const UNREADABLE_IN_3_4 = "1|5-2|1: velocity = 1";

  beforeEach(() => {
    mocks = setupUpdateClipMocks();
    setupMidiClipMock(mocks.clip123, {
      is_arrangement_clip: 1,
      start_time: 0,
      end_time: 8,
    });
    setupMidiClipMock(mocks.clip456, {
      is_arrangement_clip: 1,
      start_time: 8,
      end_time: 16,
      signature_numerator: 3,
      signature_denominator: 4,
    });
    mockMergeNoteTracking(mocks.clip123, [note(60, 4)]);
    mockMergeNoteTracking(mocks.clip456, [note(60, 3)]);
  });

  it("refuses the whole call, and cuts nothing, when a clip to be cut can't read it", async () => {
    await expect(
      updateClip({
        id: "123,456",
        name: "X,Y",
        transforms: UNREADABLE_IN_3_4,
        arrangementSplit: "2|1",
      }),
    ).rejects.toThrow("Invalid time range");

    expectClipUntouched(mocks.clip123);
    expectClipUntouched(mocks.clip456);
  });

  it("skips only that clip when the call doesn't split", async () => {
    const result = (await updateClip({
      id: "123,456",
      name: "X,Y",
      transforms: UNREADABLE_IN_3_4,
    })) as object[];

    expect(result[0]).not.toHaveProperty("ok");
    expect(mocks.clip123.set).toHaveBeenCalledWith("name", "X");
    expect(result[1]).toStrictEqual({
      id: "456",
      ok: false,
      detail: expect.stringContaining("Invalid time range"),
    });
    expectClipUntouched(mocks.clip456);
  });
});
