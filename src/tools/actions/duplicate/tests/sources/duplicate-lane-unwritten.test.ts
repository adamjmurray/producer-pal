// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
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
import { answerEnvelopeList } from "#src/tools/clip/tests/envelope-clips/envelope-write-test-helpers.ts";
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

/**
 * Have the remote script list a pan and a device envelope on the source clip.
 * @param state - The `automation_state` both parameters report on its track
 */
function listEnvelopes(state: number): void {
  answerEnvelopeList([
    { parameter_name: "pan", parameter: { automation_state: state } },
    {
      device: "d1",
      parameter_index: 3,
      parameter: { name: "Frequency", automation_state: state },
    },
  ]);
}

/**
 * @param state - The `automation_state` of track 2's own pan
 */
function registerDestinationPan(state: number): void {
  registerMockObject("pan2", {
    path: `${livePath.track(2).mixerDevice()} panning`,
    properties: { automation_state: state },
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
    answerEnvelopeList(null);

    expect(await copyDetail()).toBe(WRITTEN);
  });
});
