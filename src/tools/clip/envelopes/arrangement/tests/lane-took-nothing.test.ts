// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Whether a session clip's copy to another track left a lane unwritten: only
// the mixer envelopes copy there, onto the target track's own mixer.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  mockNonExistentObjects,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  checkLaneWritten,
  laneTookNothing,
} from "#src/tools/clip/envelopes/arrangement/check-lane-written.ts";
import { ENVELOPE_ROUTES } from "#src/tools/clip/envelopes/remote-script-envelope-contract.ts";
import { type ClipResult } from "#src/tools/clip/helpers/clip-results.ts";

vi.mock(
  import("#src/live-api-adapter/protocols/node-request-v8-protocol.ts"),
  () => ({
    requestNode: vi.fn(),
    handleNodeResponse: vi.fn(),
  }),
);

/** The envelopes the remote script lists for the scratch clip. */
type Listed = Array<{
  device?: string;
  parameter_name?: string;
  parameter: { automation_state: number };
}>;

/**
 * Have the list route answer with these envelopes.
 * @param envelopes - What the scratch clip automates
 */
function answerList(envelopes: Listed): void {
  vi.mocked(requestNode).mockResolvedValue({
    success: true,
    result: { available: true, result: { envelopes } },
  });
}

/** Where the copy went: another track, whose volume lane is in this state. */
function registerTargetTrack(volumeState: number): void {
  const track = livePath.track(1);

  registerMockObject("target", {
    path: track,
    type: "Track",
    properties: { playing_slot_index: -1 },
  });
  registerMockObject("target-volume", {
    path: `${track.mixerDevice()} volume`,
    type: "DeviceParameter",
    properties: { automation_state: volumeState },
  });
}

describe("laneTookNothing - a copy to another track", () => {
  const clip = { trackIndex: 0, slot: 0 };

  beforeEach(() => {
    vi.clearAllMocks();
    mockNonExistentObjects();
  });

  it("is true when a mixer envelope's lane is missing on the target", async () => {
    registerTargetTrack(0);
    answerList([
      { parameter_name: "volume", parameter: { automation_state: 1 } },
    ]);

    expect(await laneTookNothing(clip, 1, {})).toBe(true);
  });

  it("is false when the target's lane is there", async () => {
    registerTargetTrack(1);
    answerList([
      { parameter_name: "volume", parameter: { automation_state: 0 } },
    ]);

    expect(await laneTookNothing(clip, 1, {})).toBe(false);
  });

  it("says it can't tell, not that a lane is missing, when the look throws", async () => {
    registerTargetTrack(0);
    vi.mocked(requestNode).mockRejectedValue(new Error("boom"));

    expect(await laneTookNothing(clip, 1, {})).toBe(false);
  });

  it("ignores a device envelope, which doesn't copy to another track", async () => {
    registerTargetTrack(0);
    answerList([
      {
        device: "d0",
        parameter_name: "volume",
        parameter: { automation_state: 0 },
      },
    ]);

    expect(await laneTookNothing(clip, 1, {})).toBe(false);
  });
});

describe("checkLaneWritten", () => {
  it("doesn't look when the entry names no written lines", async () => {
    vi.clearAllMocks();
    // A track that follows the arrangement, which a look would go on to ask.
    registerMockObject("track", {
      path: livePath.track(0),
      type: "Track",
      properties: { playing_slot_index: -1 },
    });
    registerMockObject("carrier", {
      path: livePath.track(0).clipSlot(0).clip(),
      type: "Clip",
    });

    const entry: ClipResult = { id: "carrier", path: "t0/s0" };

    await checkLaneWritten(entry, { trackIndex: 0, carrierId: "carrier" }, {});

    expect(requestNode).not.toHaveBeenCalledWith(
      ENVELOPE_ROUTES.list,
      expect.anything(),
      expect.anything(),
    );
    expect(entry).toStrictEqual({ id: "carrier", path: "t0/s0" });
  });
});
