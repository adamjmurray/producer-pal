// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// What a session clip's copy to the arrangement left unwritten, and why. On
// another track only the mixer envelopes copy, onto that track's own mixer.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  mockNonExistentObjects,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { checkLaneWritten } from "#src/tools/clip/envelopes/arrangement/check-lane-written.ts";
import { laneOutcome } from "#src/tools/clip/envelopes/arrangement/lane-outcome.ts";
import { ENVELOPE_ROUTES } from "#src/tools/clip/envelopes/remote-script-envelope-contract.ts";
import { type ClipResult } from "#src/tools/clip/helpers/clip-results.ts";
import {
  answerLaneRoutes,
  type LaneEnvelope,
  laneReads,
} from "./lane-route-test-helpers.ts";

vi.mock(
  import("#src/live-api-adapter/protocols/node-request-v8-protocol.ts"),
  () => ({
    requestNode: vi.fn(),
    handleNodeResponse: vi.fn(),
  }),
);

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

describe("laneOutcome - a copy to another track", () => {
  const clip = { trackIndex: 0, slot: 0, copiedSpans: () => [] };

  beforeEach(() => {
    vi.clearAllMocks();
    mockNonExistentObjects();
  });

  it("is the lock when a mixer envelope's lane is missing on the target", async () => {
    registerTargetTrack(0);
    answerLaneRoutes([
      { parameter_name: "volume", parameter: { automation_state: 1 } },
    ]);

    expect(await laneOutcome(clip, 1, {})).toStrictEqual({ locked: true });
  });

  it("is nothing when the target's lane is there", async () => {
    registerTargetTrack(1);
    answerLaneRoutes([
      { parameter_name: "volume", parameter: { automation_state: 0 } },
    ]);

    expect(await laneOutcome(clip, 1, {})).toStrictEqual({});
  });

  it("says it can't tell, not that a lane is missing, when the look throws", async () => {
    registerTargetTrack(0);
    vi.mocked(requestNode).mockRejectedValue(new Error("boom"));

    expect(await laneOutcome(clip, 1, {})).toStrictEqual({});
  });

  it("ignores a device envelope, which doesn't copy to another track", async () => {
    registerTargetTrack(0);
    answerLaneRoutes([
      {
        device: "d0",
        parameter_name: "volume",
        parameter: { automation_state: 0 },
      },
    ]);

    expect(await laneOutcome(clip, 1, {})).toStrictEqual({});
  });
});

describe("laneOutcome - a copy on its own track", () => {
  const FLAT = "no lane written: it stays at the value it already has";
  const UNCHECKED =
    "no lane written: couldn't check why; Options > Lock Envelopes may be on";

  /** An envelope whose parameter has no lane. */
  const missing = (
    name: string,
    rest: Omit<LaneEnvelope, "parameter_name"> = {},
  ): LaneEnvelope => ({
    parameter_name: name,
    ...rest,
    parameter: { automation_state: 0, ...rest.parameter },
  });

  /**
   * @param envelopes - What the clip automates
   * @param track - More properties of its track
   * @returns What its copy onto its own track left unwritten
   */
  const outcomeOf = (
    envelopes: LaneEnvelope[],
    track: Record<string, unknown> = {},
  ): ReturnType<typeof laneOutcome> => {
    registerMockObject("track", {
      path: livePath.track(0),
      type: "Track",
      properties: { playing_slot_index: -1, ...track },
    });
    answerLaneRoutes(envelopes);

    return laneOutcome(
      { trackIndex: 0, slot: 0, copiedSpans: () => [{ from: 0, to: 8 }] },
      0,
      {},
    );
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockNonExistentObjects();
  });

  it("names envelopes flat at the current value once per reason", async () => {
    const outcome = await outcomeOf([
      missing("pan", { points: [0] }),
      {
        device: "d1",
        parameter_index: 3,
        parameter: { name: "Gain", automation_state: 0, value: 0.5 },
        // A hair off, as a stored value can read back
        points: [0.5, 0.50001],
      },
      { parameter_name: "volume", parameter: { automation_state: 1 } },
    ]);

    expect(outcome).toStrictEqual({
      missing: { note: `pan, Gain (t0/d1): ${FLAT}`, written: 1 },
    });
  });

  it("reads only the envelopes with no lane", async () => {
    await outcomeOf([
      { parameter_name: "volume", parameter: { automation_state: 1 } },
      missing("pan", { points: [0] }),
    ]);

    expect(laneReads()).toBe(1);
  });

  it.each([
    ["ramps", [0, 1]],
    ["is flat at another value", [0.3]],
    ["is off by a little more than rounding", [0, 0.001]],
  ])("is the lock when an envelope %s", async (_name, points) => {
    expect(
      await outcomeOf([
        missing("pan", { points: [0] }),
        missing("send0", { points }),
      ]),
    ).toStrictEqual({ locked: true });
  });

  it("doesn't blame the lock for an envelope it couldn't read, and reads the rest", async () => {
    expect(
      await outcomeOf([
        missing("pan", { readFails: "refused" }),
        missing("volume", { points: [0] }),
      ]),
    ).toStrictEqual({
      missing: { note: `pan: ${UNCHECKED}; volume: ${FLAT}`, written: 0 },
    });
  });

  it.each(["unanswered", "throws"] as const)(
    "reads no more once a read is %s",
    async (readFails) => {
      expect(
        await outcomeOf([
          missing("pan", { readFails }),
          missing("volume", { points: [0] }),
        ]),
      ).toStrictEqual({
        missing: { note: `pan, volume: ${UNCHECKED}`, written: 0 },
      });
      expect(laneReads()).toBe(1);
    },
  );

  it.each([
    ["truncated", { truncated: true }],
    ["missing", { exists: false, events: undefined }],
  ])("can't say why when the events are %s", async (_name, read) => {
    expect(
      await outcomeOf([missing("pan", { points: [0], read })]),
    ).toStrictEqual({
      missing: { note: `pan: ${UNCHECKED}`, written: 0 },
    });
  });

  it("puts a mixer with no lane down to a missing instrument, without reading", async () => {
    expect(
      await outcomeOf([missing("volume"), missing("pan", { points: [0] })], {
        has_audio_output: 0,
      }),
    ).toStrictEqual({
      missing: {
        note: "volume, pan: no lane written: the track has no instrument, so its mixer can't be automated on the arrangement; add one first",
        written: 0,
      },
    });
    expect(laneReads()).toBe(0);
  });

  it("doesn't put a device parameter down to a missing instrument", async () => {
    expect(
      await outcomeOf(
        [
          {
            device: "d0",
            parameter_index: 1,
            parameter: { name: "Rate", automation_state: 0 },
          },
        ],
        { has_audio_output: 0 },
      ),
    ).toStrictEqual({ locked: true });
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

    await checkLaneWritten(
      entry,
      { trackIndex: 0, carrierId: "carrier", lengthBeats: 4 },
      {},
    );

    expect(requestNode).not.toHaveBeenCalledWith(
      ENVELOPE_ROUTES.list,
      expect.anything(),
      expect.anything(),
    );
    expect(entry).toStrictEqual({ id: "carrier", path: "t0/s0" });
  });
});
