// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// The plan hands the ordering what the pipeline knows of the targets, and each
// target what the ordering decided. The ordering itself is stubbed here.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import { noteClipReason } from "#src/tools/clip/update/helpers/entries/clip-reasons.ts";
import {
  type ClipMoves,
  orderArrangementMoves,
} from "#src/tools/clip/update/helpers/arrangement/update-clip-move-order.ts";
import { type ClipPayload } from "#src/tools/clip/update/helpers/call/resolve-clip-targets.ts";
import { type ClipCall } from "#src/tools/clip/update/helpers/call/parse-clip-call.ts";
import { planClipMoves } from "#src/tools/clip/update/helpers/call/plan-clip-moves.ts";
import { type Target } from "#src/tools/shared/write-pipeline/write-pipeline-types.ts";

vi.mock(
  import("#src/tools/clip/update/helpers/arrangement/update-clip-move-order.ts"),
  () => ({
    orderArrangementMoves: vi.fn(),
  }),
);

const CALL = {} as ClipCall;

/**
 * A target holding a clip, which goes nowhere unless told otherwise.
 * @param id - The clip's id
 * @param skip - Why the target is skipped, if it is
 * @param goes - Where the call sends the clip, and what it asks of its span
 * @returns The target
 */
function target(
  id: string,
  skip?: string,
  goes: Partial<ClipPayload> = {},
): Target<ClipPayload> {
  const payload = {
    clip: LiveAPI.from(id),
    destination: null,
    startBeats: null,
    lengthBeats: null,
    ...goes,
  } as unknown as ClipPayload;

  return {
    data: payload,
    ...(skip != null && { skip }),
  } as Target<ClipPayload>;
}

/**
 * Make the ordering put the written clips in call order, blocking some.
 * @param order - The positions among the written clips, in the order to write
 * @param blocked - Ids of the clips it says are blocked
 */
function orderingIs(order: number[], blocked: string[] = []): void {
  vi.mocked(orderArrangementMoves).mockReturnValue({
    order,
    blockedIds: new Set(blocked),
    dependencies: order.map(() => new Set()),
    vacates: order.map(() => false),
  });
}

/** What no target has been superseded by. */
const NONE = { unwritten: new Set<number>(), shortenedBy: new Map() };

/**
 * What the plan told the ordering about who waits for whom.
 * @returns The ordering's `after` argument from its first call
 */
function afterGiven(): unknown {
  return vi.mocked(orderArrangementMoves).mock.calls[0]?.[3];
}

describe("planClipMoves", () => {
  beforeEach(() => {
    registerMockObject("1", { path: "live_set tracks 0 arrangement_clips 0" });
    registerMockObject("2", { path: "live_set tracks 0 arrangement_clips 1" });
    vi.mocked(orderArrangementMoves).mockReset();
  });

  it("makes no clip wait for a cut it is cut by when that target is skipped", () => {
    orderingIs([0]);

    planClipMoves([target("1"), target("2", "no such clip")], CALL, {
      unwritten: new Set([1]),
      shortenedBy: new Map([[0, [1]]]),
    });

    expect(afterGiven()).toStrictEqual([new Set()]);
  });

  it("makes a clip wait for the clip that cuts it", () => {
    orderingIs([1, 0]);

    const plan = planClipMoves([target("1"), target("2")], CALL, {
      unwritten: new Set(),
      shortenedBy: new Map([[0, [1]]]),
    });

    expect(afterGiven()).toStrictEqual([new Set(), new Set([0])]);
    expect(plan.order).toStrictEqual([1, 0]);
  });

  it("ignores a cut by a target that was never written", () => {
    orderingIs([0]);

    planClipMoves([target("1", "no such clip"), target("2")], CALL, {
      unwritten: new Set([0]),
      shortenedBy: new Map([[0, [1]]]),
    });

    expect(afterGiven()).toStrictEqual([new Set()]);
  });

  it("gives a blocked clip no reason when the ordering said none", () => {
    orderingIs([0], ["1"]);

    expect(
      planClipMoves([target("1")], CALL, NONE).each?.[0]?.blocked,
    ).toBeNull();
  });

  it("hands a blocked clip the first reason the ordering gave for it", () => {
    vi.mocked(orderArrangementMoves).mockImplementation(
      (_clips, _moves, reasons) => {
        noteClipReason(reasons, "1", "first reason");
        noteClipReason(reasons, "1", "second reason");

        return {
          order: [0],
          blockedIds: new Set(["1"]),
          dependencies: [new Set()],
          vacates: [false],
        };
      },
    );

    expect(planClipMoves([target("1")], CALL, NONE).each?.[0]?.blocked).toBe(
      "first reason",
    );
  });

  it("hands the ordering each written clip's start, length and destination", () => {
    orderingIs([0, 1]);

    const lane = { kind: "track", trackIndex: 3 } as const;

    planClipMoves(
      [
        target("1", undefined, {
          startBeats: 8,
          lengthBeats: 4,
          destination: lane,
        }),
        target("2"),
        target("3", "no such clip", { startBeats: 1 }),
      ],
      CALL,
      NONE,
    );

    const [clips, moves] = vi.mocked(orderArrangementMoves).mock
      .calls[0] as unknown as [LiveAPI[], ClipMoves];
    const [first, second] = clips as [LiveAPI, LiveAPI];

    expect(clips).toHaveLength(2);
    expect(moves.startBeatsFor(first)).toBe(8);
    expect(moves.lengthBeatsFor(first)).toBe(4);
    expect(moves.startBeatsFor(second)).toBeNull();
    expect(moves.lengthBeatsFor(second)).toBeNull();
    expect(moves.destinationById).toStrictEqual(new Map([["1", lane]]));
  });

  it("numbers every target, a skipped one too, and says what it waits for", () => {
    orderingIs([0]);

    const plan = planClipMoves(
      [target("1"), target("2", "no such clip")],
      CALL,
      { unwritten: new Set([1]), shortenedBy: new Map() },
    );

    expect(plan.each).toStrictEqual([
      {
        blocked: null,
        waitsFor: [],
        vacates: false,
        firstIndex: 0,
        clipCount: 2,
      },
      {
        blocked: null,
        waitsFor: [],
        vacates: false,
        firstIndex: 1,
        clipCount: 2,
      },
    ]);
  });

  it("takes the caller's own numbers when it has them", () => {
    orderingIs([0, 1]);

    const plan = planClipMoves([target("1"), target("2")], CALL, NONE, {
      indexes: [4, 7],
      count: 9,
    });

    expect(plan.each?.map(({ firstIndex }) => firstIndex)).toStrictEqual([
      4, 7,
    ]);
    expect(plan.each?.map(({ clipCount }) => clipCount)).toStrictEqual([9, 9]);
  });
});
