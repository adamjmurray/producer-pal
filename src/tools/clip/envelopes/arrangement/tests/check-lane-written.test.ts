// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// After a stamp, the entry says when the lane took nothing, which is what
// Live does while Options > Lock Envelopes is on.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import { applyClipEnvelopes } from "#src/tools/clip/envelopes/apply-clip-envelopes.ts";
import { LANE_NOT_WRITTEN } from "#src/tools/clip/envelopes/arrangement/check-lane-written.ts";
import { ENVELOPE_ROUTES } from "#src/tools/clip/envelopes/remote-script-envelope-contract.ts";
import { type ClipResult } from "#src/tools/clip/helpers/clip-results.ts";
import { answerLaneRoutes } from "./lane-route-test-helpers.ts";
import {
  CLIP_ID,
  type LaneWorld,
  registerLaneWorld,
} from "./lane-world-test-helpers.ts";

vi.mock(
  import("#src/live-api-adapter/protocols/node-request-v8-protocol.ts"),
  () => ({
    requestNode: vi.fn(),
    handleNodeResponse: vi.fn(),
  }),
);

const FLAT = "no lane written: it stays at the value it already has";

const LINES = [
  { target: "volume", notation: "1|1 0 / 3|1 1" },
  { target: "pan", notation: "1|1 0 / 3|1 1" },
];

/**
 * Have the write route succeed, the list route report each stamped parameter's
 * `automation_state`, and the read route answer with the ramp in LINES.
 * @param states - One per parameter the scratch clip automates, or null for
 *   a remote script that has gone
 */
function answerRoutes(states: number[] | null): void {
  vi.mocked(requestNode).mockReset();
  vi.mocked(requestNode).mockImplementation((route) => {
    if (route === ENVELOPE_ROUTES.read) {
      return Promise.resolve({
        success: true,
        result: {
          available: true,
          result: {
            events: [
              { time: 0, value: 0 },
              { time: 8, value: 1 },
            ],
          },
        },
      });
    }

    if (route !== ENVELOPE_ROUTES.list) {
      return Promise.resolve({
        success: true,
        result: { available: true, result: {} },
      });
    }

    return Promise.resolve({
      success: true,
      result:
        states == null
          ? { available: false }
          : {
              available: true,
              result: {
                envelopes: states.map((state) => ({
                  parameter: {
                    automation_state: state,
                    value: 0,
                    min: 0,
                    max: 1,
                  },
                })),
              },
            },
    });
  });
}

/**
 * @returns The args of each list route call, less the expiry
 */
function lists(): unknown[] {
  return vi
    .mocked(requestNode)
    .mock.calls.filter((call) => call[0] === ENVELOPE_ROUTES.list)
    .map(([, args]) => {
      const { expiresInMs: _expiry, ...rest } = args as Record<string, unknown>;

      return rest;
    });
}

describe("applyClipEnvelopes - arrangement clip - lane check", () => {
  let world: LaneWorld;

  /**
   * @param playingSlotIndex - The track's `playing_slot_index`
   * @returns The clip's entry after writing both lines
   */
  async function apply(playingSlotIndex = -1): Promise<ClipResult> {
    world = registerLaneWorld({ playingSlotIndex });

    const entry: ClipResult = { id: CLIP_ID, path: "t0[5|1]" };

    await applyClipEnvelopes(entry, LINES, {});

    return entry;
  }

  beforeEach(() => {
    answerRoutes([1, 1]);
  });

  it("reports the lines written when every stamped parameter has a lane", async () => {
    const entry = await apply();

    expect(entry).toStrictEqual({ id: "802", path: "t0[5|1]", envelopes: 2 });
    expect(lists()).toStrictEqual([{ track: "t0", slot: 1 }]);
    expect(world.scratchClipLeft()).toBe(false);
  });

  it("says the lane wasn't written when a stamped parameter has none", async () => {
    answerRoutes([0, 0]);

    const entry = await apply();

    expect(entry).toStrictEqual({
      id: "802",
      path: "t0[5|1]",
      envelopes: 0,
      detail: LANE_NOT_WRITTEN,
    });
    expect(world.scratchClipLeft()).toBe(false);
  });

  it("says so even when another parameter already had a lane", async () => {
    answerRoutes([1, 0]);

    const entry = await apply();

    expect(entry.envelopes).toBe(0);
    expect(entry.detail).toBe(LANE_NOT_WRITTEN);
  });

  it("doesn't look while the track plays from Session, where nothing reads as automated", async () => {
    answerRoutes([0, 0]);

    const entry = await apply(2);

    expect(entry).toStrictEqual({ id: "802", path: "t0[5|1]", envelopes: 2 });
    expect(lists()).toStrictEqual([]);
  });

  it("stays silent when the remote script can't be asked", async () => {
    answerRoutes(null);

    const entry = await apply();

    expect(entry).toStrictEqual({ id: "802", path: "t0[5|1]", envelopes: 2 });
  });

  it("stays silent when looking for the lane throws", async () => {
    const answer = vi.mocked(requestNode).getMockImplementation() as (
      ...args: Parameters<typeof requestNode>
    ) => ReturnType<typeof requestNode>;

    vi.mocked(requestNode).mockImplementation((route, ...rest) => {
      if (route === ENVELOPE_ROUTES.list) {
        throw new Error("boom");
      }

      return answer(route, ...rest);
    });

    const entry = await apply();

    expect(entry).toStrictEqual({ id: "802", path: "t0[5|1]", envelopes: 2 });
  });

  it("tells the caller to have the user turn Lock Envelopes off", () => {
    expect(LANE_NOT_WRITTEN).toBe(
      "not written to the lane: Live copied no automation, as it does while Options > Lock Envelopes is on; have the user turn it off, then re-run",
    );
  });

  it("counts the lanes that were written and says why another wasn't", async () => {
    world = registerLaneWorld({ playingSlotIndex: -1 });
    answerLaneRoutes([
      { parameter_name: "volume", parameter: { automation_state: 1 } },
      {
        parameter_name: "pan",
        parameter: { automation_state: 0 },
        points: [0],
      },
    ]);

    const entry: ClipResult = { id: CLIP_ID, path: "t0[5|1]" };

    await applyClipEnvelopes(entry, LINES, {});

    expect(entry).toStrictEqual({
      id: "802",
      path: "t0[5|1]",
      envelopes: 1,
      detail: `pan: ${FLAT}`,
    });
    expect(world.scratchClipLeft()).toBe(false);
  });

  it.each([
    ["only moves past the clip end", 8, `volume: ${FLAT}`],
    ["ramps across the clip end", 7, LANE_NOT_WRITTEN],
  ])(
    "judges the clip's own span of an envelope that %s",
    async (_name, lastHeld, said) => {
      world = registerLaneWorld({ playingSlotIndex: -1 });
      answerLaneRoutes([
        {
          parameter_name: "volume",
          parameter: { automation_state: 0 },
          points: [
            { time: 0, value: 0 },
            { time: lastHeld, value: 0 },
            { time: 12, value: 1 },
          ],
        },
      ]);

      const entry: ClipResult = { id: CLIP_ID, path: "t0[5|1]" };

      await applyClipEnvelopes(entry, LINES.slice(0, 1), {});

      expect(entry.envelopes).toBe(0);
      expect(entry.detail).toBe(said);
    },
  );

  it("doesn't count a lane that a stalled line wrote", async () => {
    world = registerLaneWorld({ playingSlotIndex: -1 });
    answerLaneRoutes([
      { parameter_name: "volume", parameter: { automation_state: 1 } },
      { parameter_name: "send0", parameter: { automation_state: 1 } },
      {
        parameter_name: "pan",
        parameter: { automation_state: 0 },
        points: [0],
      },
    ]);

    const entry: ClipResult = { id: CLIP_ID, path: "t0[5|1]" };

    await applyClipEnvelopes(entry, LINES.slice(0, 1), {});

    expect(entry.envelopes).toBe(1);
  });

  it("doesn't look when the stamp failed", async () => {
    world = registerLaneWorld({ playingSlotIndex: -1 });

    world.onCopy = () => {
      throw new Error("no");
    };

    const entry: ClipResult = { id: CLIP_ID, path: "t0[5|1]" };

    await applyClipEnvelopes(entry, LINES, {});

    expect(entry.envelopes).toBe(0);
    expect(lists()).toStrictEqual([]);
  });
});
