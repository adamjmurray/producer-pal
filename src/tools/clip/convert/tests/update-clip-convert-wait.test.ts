// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// How long a conversion waits for its new track: the usual 20 seconds, or what
// the request has left when that is less.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import { waitUntil } from "#src/shared/max/v8-wait-until.ts";
import {
  mockNonExistentObjects,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  setupAudioClipMock,
  setupUpdateClipMocks,
} from "#src/tools/clip/update/helpers/update-clip-test-helpers.ts";
import { updateClip } from "#src/tools/clip/update/update-clip.ts";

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
 * The most polls the last wait for the new track was given.
 * @returns maxRetries of the wait, polled every 100 ms
 */
function lastArrivalRetries(): number {
  const [, options] = vi.mocked(waitUntil).mock.lastCall as [
    () => boolean,
    { maxRetries: number },
  ];

  return options.maxRetries;
}

describe("updateClip - how long convert waits for the new track", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    const mocks = setupUpdateClipMocks();

    setupAudioClipMock(mocks.clip123);
    registerMockObject("live-set", {
      path: "live_set",
      type: "Song",
      properties: {
        tracks: ["id", "100"],
        signature_numerator: 4,
        signature_denominator: 4,
      },
    });
    mockNonExistentObjects();
    vi.mocked(requestNode).mockResolvedValue({
      success: true,
      result: { available: true },
    });
  });

  it("waits 20 seconds when the request has no deadline", async () => {
    await updateClip({ id: "123", convert: "drums" });

    expect(lastArrivalRetries()).toBe(200);
  });

  it("waits only as long as the request has left", async () => {
    await updateClip(
      { id: "123", convert: "drums" },
      { deadline: Date.now() + 5000 },
    );

    expect(lastArrivalRetries()).toBeGreaterThan(30);
    expect(lastArrivalRetries()).toBeLessThanOrEqual(50);
  });

  it("waits the usual 20 seconds when the request has more than that left", async () => {
    await updateClip(
      { id: "123", convert: "drums" },
      { deadline: Date.now() + 120_000 },
    );

    expect(lastArrivalRetries()).toBe(200);
  });
});
