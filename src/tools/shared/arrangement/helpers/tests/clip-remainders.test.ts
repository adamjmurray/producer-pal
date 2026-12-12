// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// The one remainder look-up update-clip and duplicate share. Several landings
// can span one clip; each entry must name a piece of its own clip, or none —
// never another entry's clip or piece.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { SAME_TIME_EPSILON } from "#src/shared/config.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api-property-helpers.ts";
import {
  clearMockRegistry,
  mockNonExistentObjects,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { LaneView } from "../arrangement-lane-view.ts";
import {
  claimRemainders,
  nextLandingOrder,
  type LandedSpan,
  wholeLaneWrite,
} from "../clip-remainders.ts";

/**
 * Track 0's main lane holding these clips, each given as [start, end] in beats.
 * @param spans - Each clip's span, by id
 */
function registerLane(spans: Record<string, readonly [number, number]>): void {
  registerMockObject("live_set", {
    path: livePath.liveSet,
    properties: { signature_numerator: 4, signature_denominator: 4 },
  });

  for (const [index, [id, [start, end]]] of Object.entries(spans).entries()) {
    registerMockObject(id, {
      path: livePath.track(0).arrangementClip(index),
      properties: { start_time: start, end_time: end },
    });
  }

  registerMockObject("track_0", {
    path: livePath.track(0),
    type: "Track",
    properties: { arrangement_clips: children(...Object.keys(spans)) },
  });
}

/**
 * Where a clip landed on track 0's main lane.
 * @param start - Where it started, in beats
 * @param end - Where it ended
 * @param order - When it landed; higher is later
 * @returns The landed span
 */
function span(start: number, end: number, order: number): LandedSpan {
  return { lane: { kind: "track", trackIndex: 0 }, start, end, order };
}

/**
 * Which clip id each gone entry was given.
 * @param gone - Where each gone entry's clip landed, by entry name
 * @param others - The call's other landings
 * @param taken - Ids other entries still name
 * @returns The id found per entry name
 */
function claimedIds(
  gone: Record<string, LandedSpan>,
  others: LandedSpan[] = [],
  taken: string[] = [],
): Record<string, string> {
  const found = claimRemainders({
    entries: Object.keys(gone),
    spanOf: (entry) => gone[entry],
    written: [...Object.values(gone), ...others],
    taken,
  });

  return Object.fromEntries(
    [...found].map(([entry, { clip }]) => [entry, clip.id]),
  );
}

describe("claimRemainders", () => {
  beforeEach(() => {
    clearMockRegistry();
    mockNonExistentObjects();
  });

  it("gives a clip two landings span to the one that landed later", () => {
    registerLane({ rest: [8, 32] });

    expect(
      claimedIds({ earlier: span(0, 32, 1), later: span(8, 32, 2) }),
    ).toStrictEqual({ later: "rest" });
  });

  it("passes over a clip another entry still names", () => {
    registerLane({ sibling: [8, 32] });

    expect(claimedIds({ gone: span(0, 32, 1) }, [], ["sibling"])).toStrictEqual(
      {},
    );
  });

  // "a" split by "b" landing inside it, then "c" took the front of both.
  it("gives each entry the piece of its own clip", () => {
    registerLane({ c: [0, 6], short: [6, 16], long: [16, 32] });

    expect(
      claimedIds(
        { a: span(0, 32, 1), b: span(4, 16, 2) },
        [span(0, 6, 3)],
        ["c"],
      ),
    ).toStrictEqual({ a: "long", b: "short" });
  });

  // A later landing cut the clip into pieces; which one the entry names.
  it.each([
    ["the piece ending where it landed", { a: [8, 12], b: [20, 32] }, "b"],
    ["else the earliest piece", { a: [20, 24], b: [12, 16] }, "b"],
  ] as const)("names %s", (_name, spans, expected) => {
    registerLane(spans);

    expect(claimedIds({ gone: span(0, 32, 1) })).toStrictEqual({
      gone: expected,
    });
  });

  it("leaves out a clip reaching past either end of the span", () => {
    registerLane({ before: [-4, 12], after: [28, 36] });

    expect(claimedIds({ gone: span(0, 32, 1) })).toStrictEqual({});
  });

  // A sibling landed inside this clip's span and was then split: the entry
  // names its front, and its tail must not pass for this clip's rest.
  it("never names a clip touching a span that landed later", () => {
    registerLane({ siblingFront: [4, 6], siblingTail: [8, 12] });

    expect(
      claimedIds({ gone: span(0, 16, 1) }, [span(4, 12, 2)], ["siblingFront"]),
    ).toStrictEqual({});
  });

  // A later write of unknown span could have cut anything on its lane.
  it("claims nothing for a landing older than a write of unknown span", () => {
    registerLane({ rest: [8, 32] });

    const unknown = {
      ...wholeLaneWrite({ kind: "track", trackIndex: 0 }),
      order: 2,
    };

    expect(claimedIds({ gone: span(0, 32, 1) }, [unknown])).toStrictEqual({});
    expect(claimedIds({ gone: span(0, 32, 3) }, [unknown])).toStrictEqual({
      gone: "rest",
    });
    expect(
      claimedIds({ gone: span(0, 32, 1) }, [
        { ...unknown, lane: { kind: "track", trackIndex: 1 } },
      ]),
    ).toStrictEqual({ gone: "rest" });
  });

  it("looks up the clip it names and no other, however many the lane holds", () => {
    registerLane({
      before: [0, 4],
      rest: [8, 32],
      far: [100, 104],
      farther: [200, 204],
    });

    const lanes = new LaneView();

    lanes.clips({ kind: "track", trackIndex: 0 });

    const from = vi.spyOn(LiveAPI, "from");
    const found = claimRemainders({
      entries: ["gone"],
      spanOf: () => span(0, 32, 1),
      written: [span(0, 32, 1)],
      taken: [],
      lanes,
    });

    expect(found.get("gone")?.clip.id).toBe("rest");
    // The lane was already read, so the only look-up is the piece itself.
    expect(
      from.mock.calls.filter(([id]) => String(id).startsWith("id ")),
    ).toStrictEqual([["id rest"]]);
  });

  it("hands a clip two landings span to the one that landed later, whatever order they are listed in", () => {
    registerLane({ rest: [8, 32] });

    const found = (listed: string[]): Record<string, string> => {
      const spans: Record<string, LandedSpan> = {
        earlier: span(0, 32, 1),
        later: span(8, 32, 2),
      };
      const claimed = claimRemainders({
        entries: listed,
        spanOf: (entry) => spans[entry],
        written: [],
        taken: [],
      });

      return Object.fromEntries(
        [...claimed].map(([entry, { clip }]) => [entry, clip.id]),
      );
    };

    expect(found(["earlier", "later"])).toStrictEqual({ later: "rest" });
    expect(found(["later", "earlier"])).toStrictEqual({ later: "rest" });
  });

  it("skips an entry whose landing is unknown and still serves the others", () => {
    registerLane({ rest: [8, 32] });

    const found = claimRemainders({
      entries: ["unknown", "known"],
      spanOf: (entry) => (entry === "known" ? span(0, 32, 1) : undefined),
      written: [span(0, 32, 1)],
      taken: [],
    });

    expect([...found.keys()]).toStrictEqual(["known"]);
  });

  it("reads a lane once however many entries landed on it", () => {
    registerLane({ rest: [8, 32] });

    const lanes = new LaneView();
    const clips = vi.spyOn(lanes, "clips");

    claimRemainders({
      entries: ["a", "b", "c"],
      spanOf: (entry) => span(0, 32, entry.charCodeAt(0)),
      written: [],
      taken: [],
      lanes,
    });

    expect(clips).toHaveBeenCalledTimes(1);
  });

  it("names nothing for a clip the path grammar can't spell", () => {
    registerLane({ rest: [8, 32] });
    registerMockObject("rest", {
      path: "live_set something_else",
      properties: { start_time: 8, end_time: 32 },
    });

    expect(claimedIds({ gone: span(0, 32, 1) })).toStrictEqual({});
  });

  // Live rounds clip times, so a clip counts as inside, or as touching, within
  // SAME_TIME_EPSILON of the span's edge and not beyond it.
  it.each([
    ["starts a hair before the span", [-SAME_TIME_EPSILON / 2, 12], true],
    ["starts a full epsilon before the span", [-SAME_TIME_EPSILON, 12], false],
    ["ends a hair after the span", [20, 32 + SAME_TIME_EPSILON / 2], true],
    ["ends a full epsilon after the span", [20, 32 + SAME_TIME_EPSILON], false],
  ] as const)("a clip that %s", (_name, clip, claimed) => {
    registerLane({ rest: [clip[0], clip[1]] });

    expect(claimedIds({ gone: span(0, 32, 1) })).toStrictEqual(
      claimed ? { gone: "rest" } : {},
    );
  });

  // A clip counts as touching a later landing only when it shares more than
  // SAME_TIME_EPSILON with it; a hair of overlap is Live's rounding.
  it("claims a clip that only reaches a later landing by Live's rounding", () => {
    registerLane({ before: [8 - SAME_TIME_EPSILON, 32] });

    expect(claimedIds({ gone: span(0, 32, 1) }, [span(0, 8, 2)])).toStrictEqual(
      { gone: "before" },
    );

    registerLane({ after: [8, 28 + SAME_TIME_EPSILON] });

    expect(
      claimedIds({ gone: span(0, 32, 1) }, [span(28, 40, 2)]),
    ).toStrictEqual({ gone: "after" });
  });

  it("names the piece that ends where it landed, not one a full epsilon short", () => {
    registerLane({ early: [-30, -20], nearEnd: [-12, -SAME_TIME_EPSILON] });

    expect(claimedIds({ gone: span(-32, 0, 1) })).toStrictEqual({
      gone: "early",
    });
  });

  it("orders landings across calls to the counter", () => {
    expect(nextLandingOrder()).toBeLessThan(nextLandingOrder());
  });
});
