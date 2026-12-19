// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// What a conversion leaves in the call's progress, which the later conversions
// and the path refresh read.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  lookupMockObject,
  mockNonExistentObjects,
  registerMockObject,
  type RegisteredMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  applyClipConvert,
  newConvertProgress,
  type ClipConvert,
} from "#src/tools/clip/convert/apply-clip-convert.ts";
import { newClipReasons } from "#src/tools/clip/update/helpers/entries/clip-reasons.ts";
import {
  setupAudioClipMock,
  setupUpdateClipMocks,
} from "#src/tools/clip/update/helpers/update-clip-test-helpers.ts";

vi.mock(
  import("#src/live-api-adapter/protocols/node-request-v8-protocol.ts"),
  () => ({
    requestNode: vi.fn(),
    handleNodeResponse: vi.fn(),
  }),
);

vi.mock(import("#src/shared/max/v8-wait-until.ts"), () => ({
  waitUntil: vi.fn(() => Promise.resolve(true)),
}));

/**
 * Convert audio clip 123 and hand back what the call's progress says after.
 * @param overrides - Parts of the conversion to change
 * @returns The progress
 */
async function convert(overrides: Partial<ClipConvert> = {}) {
  const progress = newConvertProgress();

  await applyClipConvert({
    entry: { id: "123", path: "t0/s0" },
    type: "drums",
    clipId: "123",
    reasons: newClipReasons(),
    progress,
    manage: true,
    ...overrides,
  });

  return progress;
}

describe("applyClipConvert", () => {
  let liveSet: RegisteredMockObject;

  beforeEach(() => {
    vi.clearAllMocks();
    setupAudioClipMock(setupUpdateClipMocks().clip123);
    liveSet = registerMockObject("live-set", {
      path: livePath.liveSet,
      type: "Song",
      properties: { tracks: ["id", "100"] },
    });
    mockNonExistentObjects();
    vi.mocked(requestNode).mockResolvedValue({
      success: true,
      result: { available: true },
    });
  });

  it.each([
    ["a clip with no entry", { entry: undefined }],
    ["no conversion asked", { type: undefined }],
  ])("starts nothing for %s", async (_label, overrides) => {
    const progress = await convert(overrides);

    expect(requestNode).not.toHaveBeenCalled();
    expect(progress).toStrictEqual(newConvertProgress());
  });

  it("starts fresh progress with nothing made and nothing stalled", () => {
    expect(newConvertProgress()).toStrictEqual({
      madeTrack: false,
      stalled: false,
    });
  });

  it("starts nothing for a clip in a take lane", async () => {
    const takeLaneClip = registerMockObject("123", {
      path: `${livePath.track(0)} take_lanes 1 arrangement_clips 0`,
      type: "Clip",
    });

    setupAudioClipMock(takeLaneClip);

    expect(await convert()).toStrictEqual({ madeTrack: false, stalled: false });
    expect(requestNode).not.toHaveBeenCalled();
  });

  it("says no track was made, and stops the rest, when none appears", async () => {
    expect(await convert()).toStrictEqual({ madeTrack: false, stalled: true });
  });

  it("says a track was made, and goes on, when exactly one appears", async () => {
    vi.mocked(requestNode).mockImplementation(() => {
      (lookupMockObject("live-set") ?? liveSet).properties.tracks = [
        "id",
        "100",
        "id",
        "101",
      ];
      registerMockObject("101", { path: livePath.track(1), type: "Track" });

      return Promise.resolve({ success: true, result: { available: true } });
    });

    expect(await convert()).toStrictEqual({ madeTrack: true, stalled: false });
  });
});
