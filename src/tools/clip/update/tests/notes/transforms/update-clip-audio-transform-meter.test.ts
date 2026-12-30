// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import {
  expectClipUntouched,
  mockMergeNoteTracking,
  note,
  setupAudioClipMock,
  setupMidiClipMock,
  setupUpdateClipMocks,
  type UpdateClipMocks,
} from "#src/tools/clip/update/helpers/update-clip-test-helpers.ts";
import { updateClip } from "#src/tools/clip/update/update-clip.ts";
import { dbToLiveGain } from "#src/tools/shared/helpers/gain-conversion.ts";

const SIX_EIGHT = { signature_numerator: 6, signature_denominator: 8 };
const THREE_FOUR = { signature_numerator: 3, signature_denominator: 4 };
const VELOCITY_IGNORED = "velocity ignored: the clip is audio";

describe("updateClip - an audio clip's transforms are read in its own meter", () => {
  let mocks: UpdateClipMocks;

  beforeEach(() => {
    mocks = setupUpdateClipMocks();
  });

  it.each(["1|5-1|*", "1|6-2|1"])(
    "applies the gain beside a %s range on a 6/8 clip",
    async (range) => {
      setupAudioClipMock(mocks.clip123, SIX_EIGHT);

      const result = await updateClip({
        id: "123",
        transforms: `${range}: velocity += 5\ngain = -6`,
      });

      expect(result).toStrictEqual({
        id: "123",
        path: "t0/s0",
        detail: VELOCITY_IGNORED,
      });
      expect(mocks.clip123.set).toHaveBeenCalledWith("gain", dbToLiveGain(-6));
    },
  );

  it.each([
    ["6/8", SIX_EIGHT, "1|7-1|*"],
    ["3/4", THREE_FOUR, "1|4-1|*"],
    ["4/4", {}, "1|5-1|*"],
  ])("refuses a range past a %s bar", async (_label, meter, range) => {
    setupAudioClipMock(mocks.clip123, meter);

    await expect(
      updateClip({
        id: "123",
        transforms: `${range}: velocity += 5\ngain = -6`,
      }),
    ).rejects.toThrow("Invalid time range");
    expectClipUntouched(mocks.clip123);
  });

  it("reads the range in the meter the call sets", async () => {
    setupAudioClipMock(mocks.clip123, SIX_EIGHT);

    await expect(
      updateClip({
        id: "123",
        timeSignature: "4/4",
        transforms: "1|5-1|*: velocity += 5\ngain = -6",
      }),
    ).rejects.toThrow("Invalid time range");
    expectClipUntouched(mocks.clip123);
  });

  it("says a velocity-only transform does nothing on a 6/8 clip", async () => {
    setupAudioClipMock(mocks.clip123, SIX_EIGHT);

    await expect(
      updateClip({ id: "123", transforms: "1|5-1|*: velocity += 5" }),
    ).rejects.toThrow(VELOCITY_IGNORED);
  });

  it("reads preTransforms in the clip's meter before ignoring them", async () => {
    setupAudioClipMock(mocks.clip123, SIX_EIGHT);

    const result = await updateClip({
      id: "123",
      name: "X",
      preTransforms: "1|5-1|*: velocity = 0",
    });

    expect(result).toStrictEqual({
      id: "123",
      path: "t0/s0",
      detail: "preTransforms ignored: the clip is audio",
    });
  });

  it("updates a 6/8 MIDI clip and a 6/8 audio clip in one call", async () => {
    setupMidiClipMock(mocks.clip123, SIX_EIGHT);
    setupAudioClipMock(mocks.clip456, SIX_EIGHT);
    mockMergeNoteTracking(mocks.clip123, [note(60, 2)]);

    const result = await updateClip({
      id: "123,456",
      transforms: "1|5-1|*: velocity += 5\ngain = -6",
    });

    expect(result).toStrictEqual([
      expect.objectContaining({
        id: "123",
        transformed: 1,
        detail: "gain ignored: the clip is MIDI",
      }),
      { id: "456", path: "t1/s1", detail: VELOCITY_IGNORED },
    ]);
    expect(mocks.clip456.set).toHaveBeenCalledWith("gain", dbToLiveGain(-6));
  });

  it("skips only the audio clip whose meter can't read the range", async () => {
    setupAudioClipMock(mocks.clip123, SIX_EIGHT);
    setupAudioClipMock(mocks.clip456);

    const result = await updateClip({
      id: "123,456",
      transforms: "1|5-1|*: velocity += 5\ngain = -6",
    });

    expect(result).toStrictEqual([
      { id: "123", path: "t0/s0", detail: VELOCITY_IGNORED },
      {
        id: "456",
        ok: false,
        detail: expect.stringContaining("Invalid time range"),
      },
    ]);
    expectClipUntouched(mocks.clip456);
  });
});
