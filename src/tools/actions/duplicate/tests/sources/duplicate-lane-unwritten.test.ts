// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// A session clip copied to the arrangement says when the lane took none of
// its automation, which is what Live does while Options > Lock Envelopes is on.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import "../duplicate-mocks-test-helpers.ts";
import { duplicate } from "#src/tools/actions/duplicate/duplicate.ts";
import {
  registerArrangementClip,
  registerSessionClipWithEnvelopes,
  registerTrackWithArrangementDup,
} from "#src/tools/actions/duplicate/helpers/duplicate-arrangement-test-helpers.ts";
import {
  answerLaneRoutes,
  type LaneEnvelope,
} from "#src/tools/clip/envelopes/arrangement/tests/lane-route-test-helpers.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";

vi.mock(
  import("#src/live-api-adapter/protocols/node-request-v8-protocol.ts"),
  () => ({
    requestNode: vi.fn(),
    handleNodeResponse: vi.fn(),
  }),
);

const WRITTEN =
  "wrote its automation to the track's arrangement lane over this span";
const UNWRITTEN =
  "its automation was not written to the track's arrangement lane: Live copied no automation, as it does while Options > Lock Envelopes is on; have the user turn it off, then re-run";
const DROPPED =
  "dropped the device envelopes, which don't copy to another track: Frequency (t0/d1)";

const FLAT = "no lane written: it stays at the value it already has";

/**
 * Have the remote script list a pan and a device envelope on the source clip.
 * @param state - The `automation_state` both parameters report on its track
 * @param points - Each envelope's values: a ramp unless given
 * @param points.pan - The pan's
 * @param points.frequency - The device parameter's
 */
function listEnvelopes(
  state: number,
  points: Partial<Record<"pan" | "frequency", LaneEnvelope["points"]>> = {},
): void {
  answerLaneRoutes([
    {
      parameter_name: "pan",
      parameter: { automation_state: state },
      points: points.pan,
    },
    {
      device: "d1",
      parameter_index: 3,
      parameter: { name: "Frequency", automation_state: state },
      points: points.frequency,
    },
  ]);
}

/**
 * @param state - The `automation_state` of track 2's own pan
 * @param value - Its value
 */
function registerDestinationPan(state: number, value = 0): void {
  registerMockObject("pan2", {
    path: `${livePath.track(2).mixerDevice()} panning`,
    properties: { automation_state: state, value },
  });
}

/**
 * @param args - What to add to a copy of the clip to the arrangement at 3|1
 * @returns The copy's detail
 */
async function copyDetail(args: Record<string, unknown> = {}): Promise<string> {
  const result = (await duplicate({
    type: "clip",
    id: "clip1",
    arrangementStart: "3|1",
    ...args,
  })) as Record<string, unknown>;

  return String(result.detail);
}

describe("ppal-duplicate - a session clip's copy that left the lane unwritten", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    registerSessionClipWithEnvelopes();
    registerTrackWithArrangementDup(0, { playing_slot_index: -1 });
    registerTrackWithArrangementDup(2, {
      has_midi_input: 1,
      playing_slot_index: -1,
    });
    registerArrangementClip(0, 0, 8);
    registerArrangementClip(2, 0, 8);
  });

  it("says so when a parameter the clip automates has no lane", async () => {
    listEnvelopes(0);

    expect(await copyDetail()).toBe(UNWRITTEN);
  });

  it("says the lane was written when each has one", async () => {
    listEnvelopes(1);

    expect(await copyDetail()).toBe(WRITTEN);
  });

  it("says so on a copy at another length", async () => {
    listEnvelopes(0);

    expect(await copyDetail({ arrangementLength: "2bar" })).toContain(
      UNWRITTEN,
    );
  });

  it("looks at the other track's own mixer for a copy onto another track", async () => {
    listEnvelopes(1);
    registerDestinationPan(0);

    expect(await copyDetail({ toPath: "t2" })).toBe(`${UNWRITTEN}; ${DROPPED}`);
  });

  it("says the lane was written when the other track's mixer has one", async () => {
    listEnvelopes(0);
    registerDestinationPan(1);

    expect(await copyDetail({ toPath: "t2" })).toBe(`${WRITTEN}; ${DROPPED}`);
  });

  it("says the lane was written when the remote script can't be asked", async () => {
    answerLaneRoutes(null);

    expect(await copyDetail()).toBe(WRITTEN);
  });

  it("names the parameters whose envelope is flat at the value they have", async () => {
    listEnvelopes(0, { pan: [0], frequency: [0, 0] });

    expect(await copyDetail()).toBe(`pan, Frequency (t0/d1): ${FLAT}`);
  });

  it("still blames the lock when one missing lane's envelope moves", async () => {
    listEnvelopes(0, { pan: [0] });

    expect(await copyDetail()).toBe(UNWRITTEN);
  });

  it.each([
    ["at", 0.5, `pan: ${FLAT}`],
    ["away from", 0, UNWRITTEN],
  ])(
    "compares a flat envelope %s the other track's own value",
    async (_name, value, said) => {
      listEnvelopes(1, { pan: [0.5] });
      registerDestinationPan(0, value);

      expect(await copyDetail({ toPath: "t2" })).toBe(`${said}; ${DROPPED}`);
    },
  );

  describe("with an envelope that moves only in part of the clip", () => {
    const LANES = `pan, Frequency (t0/d1): ${FLAT}`;

    /**
     * Automate both parameters off their value from one beat to another.
     * @param from - Where they leave it
     * @param to - Where they come back
     */
    function moveBetween(from: number, to: number): void {
      const points = [
        { time: 0, value: 0 },
        { time: from, value: 0 },
        { time: from, value: 1 },
        { time: to, value: 1 },
        { time: to, value: 0 },
      ];

      listEnvelopes(0, { pan: points, frequency: points });
    }

    /**
     * Loop the clip over beats 4 to 8, played from its start marker.
     * @param startMarker - Where it starts
     */
    function loopSecondBar(startMarker: number): void {
      Object.assign(registerSessionClipWithEnvelopes().properties, {
        looping: 1,
        loop_start: 4,
        loop_end: 8,
        start_marker: startMarker,
        end_marker: 8,
      });
    }

    it.each([
      ["leaves out what is outside the loop", 4, LANES],
      ["takes in the pre-roll before it", 0, UNWRITTEN],
    ])("%s", async (_name, startMarker, said) => {
      loopSecondBar(startMarker);
      moveBetween(1, 2);

      expect(await copyDetail()).toBe(said);
    });

    it.each([
      ["leaves out what a shorter copy cuts off", "n2/4", LANES],
      ["takes in what a copy at that length plays", "n3/4", UNWRITTEN],
      ["takes in the whole clip at its own length", "1bar", UNWRITTEN],
    ])("%s", async (_name, arrangementLength, said) => {
      moveBetween(2, 4);

      expect(await copyDetail({ arrangementLength })).toContain(said);
    });

    it.each([
      ["leaves out what a source range skips", 0, 2, LANES],
      ["takes in what a source range plays", 2, 3, UNWRITTEN],
    ])("%s", async (_name, from, to, said) => {
      moveBetween(from, to);

      expect(
        await copyDetail({ sourceStart: "1|3", arrangementLength: "n2/4" }),
      ).toContain(said);
    });
  });

  it("says the lane was written, and which parameter got none", async () => {
    answerLaneRoutes([
      {
        parameter_name: "pan",
        parameter: { automation_state: 0 },
        points: [0],
      },
      { parameter_name: "volume", parameter: { automation_state: 1 } },
    ]);

    expect(await copyDetail()).toBe(`${WRITTEN}; pan: ${FLAT}`);
  });

  it("says a track with no instrument takes no mixer automation", async () => {
    registerTrackWithArrangementDup(2, {
      has_midi_input: 1,
      has_audio_output: 0,
      playing_slot_index: -1,
    });
    listEnvelopes(1);
    registerDestinationPan(0);

    expect(await copyDetail({ toPath: "t2" })).toBe(
      `pan: no lane written: the track has no instrument, so its mixer can't be automated on the arrangement; add one first; ${DROPPED}`,
    );
  });
});
