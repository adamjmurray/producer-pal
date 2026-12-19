// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A clip named by path that Live then fails on still answers with its id: the
// path alone would leave the caller no handle on a clip that changed.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyClipEnvelopes } from "#src/tools/clip/envelopes/apply-clip-envelopes.ts";
import {
  mockMergeNoteTracking,
  setupAudioClipMock,
  setupMidiClipMock,
  setupUpdateClipMocks,
  type UpdateClipMocks,
} from "#src/tools/clip/update/helpers/update-clip-test-helpers.ts";
import { updateClip } from "#src/tools/clip/update/update-clip.ts";
import {
  failOnSet,
  LIVE_FAILURE,
} from "#src/tools/shared/tests/write-conformance/write-conformance-fixtures.ts";

vi.mock(import("#src/tools/clip/envelopes/apply-clip-envelopes.ts"), () => ({
  applyClipEnvelopes: vi.fn(),
}));

describe("updateClip - a clip named by path that then fails", () => {
  let mocks: UpdateClipMocks;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks = setupUpdateClipMocks();
    vi.mocked(applyClipEnvelopes).mockRejectedValue(new Error(LIVE_FAILURE));
  });

  it("names the clip after a property landed", async () => {
    setupMidiClipMock(mocks.clip123);
    failOnSet(mocks.clip123, "color");

    expect(
      await updateClip({ path: "t0/s0", name: "A", color: "#FF0000" }),
    ).toStrictEqual({
      id: "123",
      path: "t0/s0",
      detail: `${LIVE_FAILURE}; already changed: name`,
    });
  });

  it("names the clip after notes landed", async () => {
    setupMidiClipMock(mocks.clip123);

    expect(
      await updateClip({
        path: "t0/s0",
        notes: "C3 1|1",
        envelopes: "pan: 1|1 0.5",
      }),
    ).toStrictEqual(
      expect.objectContaining({
        id: "123",
        detail: `${LIVE_FAILURE}; already changed: notes`,
      }),
    );
  });

  it("names the clip after its meter landed", async () => {
    setupMidiClipMock(mocks.clip123);
    // The meter is written first; the name is the first property after it.
    failOnSet(mocks.clip123, "name");

    expect(
      await updateClip({ path: "t0/s0", timeSignature: "3/4", name: "A" }),
    ).toStrictEqual({
      id: "123",
      path: "t0/s0",
      detail: `${LIVE_FAILURE}; already changed: time signature`,
    });
  });

  it("names the clip once its notes were cleared and the rewrite failed", async () => {
    setupMidiClipMock(mocks.clip123, { length: 4 });
    mockMergeNoteTracking(mocks.clip123, [
      {
        pitch: 60,
        start_time: 0,
        duration: 1,
        velocity: 100,
        probability: 1,
        velocity_deviation: 0,
      },
    ]);

    const call = mocks.clip123.call.getMockImplementation();

    mocks.clip123.call.mockImplementation((method, ...args) => {
      if (method === "add_new_notes") {
        throw new Error(LIVE_FAILURE);
      }

      return call?.(method, ...args);
    });

    expect(
      await updateClip({ path: "t0/s0", transforms: "velocity += 10" }),
    ).toStrictEqual({
      id: "123",
      path: "t0/s0",
      detail: `${LIVE_FAILURE}; already changed: notes`,
    });
  });

  it("names the clip after audio params landed", async () => {
    setupAudioClipMock(mocks.clip123);

    expect(
      await updateClip({
        path: "t0/s0",
        gainDb: -6,
        envelopes: "pan: 1|1 0.5",
      }),
    ).toStrictEqual(
      expect.objectContaining({
        id: "123",
        detail: `${LIVE_FAILURE}; already changed: audio params`,
      }),
    );
  });
});
