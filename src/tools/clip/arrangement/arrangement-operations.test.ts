// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  clearMockRegistry,
  mockNonExistentObjects,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  type ClipReasons,
  newClipReasons,
} from "#src/tools/clip/update/helpers/entries/clip-reasons.ts";
import { LaneLedger } from "#src/tools/shared/arrangement/helpers/arrangement-lane-ledger.ts";
import { LaneView } from "#src/tools/shared/arrangement/helpers/arrangement-lane-view.ts";
import {
  handleArrangementLengthOperation,
  shortensArrangementClip,
} from "./arrangement-operations.ts";
import * as helpers from "./helpers/arrangement-length-changes.ts";
import * as takeLane from "./helpers/take-lane-lengthening.ts";

interface MockClipOptions {
  id?: string;
  path?: string;
  props?: Record<string, number>;
}

function createMockClip({
  id = "789",
  path = "live_set tracks 0 arrangement_clips 0",
  props = {},
}: MockClipOptions = {}): LiveAPI {
  const merged: Record<string, number> = {
    is_arrangement_clip: 1,
    start_time: 0,
    end_time: 8,
    ...props,
  };

  return {
    id,
    path,
    getProperty: vi.fn((prop: string) => merged[prop]),
  } as unknown as LiveAPI;
}

/**
 * Run handleArrangementLengthOperation on a clip it must refuse, and assert it
 * returned no clips and left `reason` on the clip's own entry.
 * @param clip - The clip stub under test
 * @param reason - Substring the clip's reason must contain
 */
function expectSkippedWithReason(clip: LiveAPI, reason: string): void {
  const reasons: ClipReasons = newClipReasons();
  const result = handleArrangementLengthOperation({
    clip,
    isAudioClip: false,
    arrangementLengthBeats: 16,
    context: {},
    reasons,
  });

  expect(result).toStrictEqual([]);
  expect(reasons.said.get(clip.id)?.join("; ")).toContain(reason);
}

describe("handleArrangementLengthOperation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("reports a session clip on its own entry", () => {
    const clip = createMockClip({ props: { is_arrangement_clip: 0 } });

    expectSkippedWithReason(clip, "ignored: this is a session clip");
  });

  it("lengthens a take-lane clip without clearing the lane", () => {
    const takeLaneSpy = vi
      .spyOn(takeLane, "lengthenTakeLaneClip")
      .mockReturnValue([{ id: "789" }]);
    const mainLaneSpy = vi.spyOn(helpers, "handleArrangementLengthening");
    const clip = createMockClip({
      path: "live_set tracks 0 take_lanes 1 arrangement_clips 0",
    });

    const result = handleArrangementLengthOperation({
      clip,
      isAudioClip: false,
      arrangementLengthBeats: 16,
      context: {},
      reasons: newClipReasons(),
    });

    expect(takeLaneSpy).toHaveBeenCalledTimes(1);
    expect(mainLaneSpy).not.toHaveBeenCalled();
    expect(result).toStrictEqual([{ id: "789" }]);
  });

  it("delegates to handleArrangementLengthening when target length is longer", () => {
    const lengtheningSpy = vi
      .spyOn(helpers, "handleArrangementLengthening")
      .mockReturnValue([{ id: "789" }]);
    const clip = createMockClip({ props: { start_time: 0, end_time: 8 } });

    const result = handleArrangementLengthOperation({
      clip,
      isAudioClip: true,
      arrangementLengthBeats: 16,
      context: {},
      reasons: newClipReasons(),
    });

    expect(lengtheningSpy).toHaveBeenCalledTimes(1);
    expect(result).toStrictEqual([{ id: "789" }]);
  });

  it("delegates to handleArrangementShortening when target length is shorter", () => {
    const shorteningSpy = vi
      .spyOn(helpers, "handleArrangementShortening")
      .mockImplementation(() => {});
    const clip = createMockClip({ props: { start_time: 0, end_time: 8 } });

    const result = handleArrangementLengthOperation({
      clip,
      isAudioClip: false,
      arrangementLengthBeats: 4,
      context: {},
      reasons: newClipReasons(),
    });

    expect(shorteningSpy).toHaveBeenCalledTimes(1);
    expect(result).toStrictEqual([]);
  });

  // Growing a clip runs over whatever sits after it, and Live says nothing
  // about the clip it destroys.
  it("says on the clip's entry what the lengthening overwrote", () => {
    const trackProps = registerClipAndNeighbour();

    vi.spyOn(helpers, "handleArrangementLengthening").mockImplementation(() => {
      trackProps.arrangement_clips = children("789");

      return [{ id: "789" }];
    });

    const reasons = newClipReasons();

    lengthen789(reasons);

    expect(reasons.said.get("789")).toStrictEqual([
      "overwrote the clip at t0[3|1]",
    ]);
    expect(reasons.landed.has("789")).toBe(true);
  });

  it("keeps what a lengthening cleared when it throws after clearing", () => {
    const trackProps = registerClipAndNeighbour();

    vi.spyOn(helpers, "handleArrangementLengthening").mockImplementation(() => {
      trackProps.arrangement_clips = children("789");
      throw new Error("boom");
    });

    const reasons = newClipReasons();

    reasons.journal = vi.fn();

    expect(() => lengthen789(reasons)).toThrow("boom");
    expect(reasons.said.get("789")).toStrictEqual([
      "overwrote the clip at t0[3|1]",
    ]);
    expect(reasons.journal).toHaveBeenCalledExactlyOnceWith(
      "overwrote the clip at t0[3|1]",
      { id: "789" },
    );
  });

  // The neighbour stays on its id but loses its start to the lengthening, so
  // only the stretch the lengthening reached tells the view to read it again.
  it("says what a lengthening trimmed without removing", () => {
    registerClipAndNeighbour();
    vi.spyOn(helpers, "handleArrangementLengthening").mockImplementation(() => {
      registerClipAndNeighbour({ neighbourStart: 12 });

      return [{ id: "789" }];
    });

    const reasons = newClipReasons();

    lengthen789(reasons);

    expect(reasons.said.get("789")).toStrictEqual([
      "shortened the clip at t0[4|1]",
    ]);
  });

  // The clip itself grew too in the second case, and is not what the lengthening
  // overwrote.
  it.each([
    ["the clip stays as it was", {}],
    ["the clip had grown too", { clipEnd: 12 }],
  ])("says what a lengthening trimmed before it threw, when %s", (_, grown) => {
    registerClipAndNeighbour();
    vi.spyOn(helpers, "handleArrangementLengthening").mockImplementation(() => {
      registerClipAndNeighbour({ neighbourStart: 12, ...grown });
      throw new Error("boom");
    });

    const reasons = newClipReasons();

    expect(() => lengthen789(reasons)).toThrow("boom");
    expect(reasons.said.get("789")).toStrictEqual([
      "shortened the clip at t0[4|1]",
    ]);
  });

  it("drops the lane from the call's view when a lengthening throws", () => {
    registerClipAndNeighbour();
    vi.spyOn(helpers, "handleArrangementLengthening").mockImplementation(() => {
      throw new Error("boom");
    });

    const lanes = new LaneView();
    const lane = { kind: "track", trackIndex: 0 } as const;

    expect(() =>
      handleArrangementLengthOperation({
        clip: LiveAPI.from("789"),
        isAudioClip: false,
        arrangementLengthBeats: 16,
        context: { lanes },
        reasons: newClipReasons(),
      }),
    ).toThrow("boom");

    // Changed unseen, as a failed write may leave it.
    registerClipAndNeighbour({ neighbourStart: 12 });

    expect(lanes.clips(lane).map(({ start }) => start)).toStrictEqual([0, 12]);
  });

  it("counts a clip cut in place as updated, and journals it", () => {
    vi.spyOn(helpers, "handleArrangementShortening").mockImplementation(
      ({ onCut }) => {
        onCut?.();
      },
    );

    const reasons = newClipReasons();

    reasons.journal = vi.fn();
    handleArrangementLengthOperation({
      clip: createMockClip({ props: { start_time: 0, end_time: 8 } }),
      isAudioClip: false,
      arrangementLengthBeats: 4,
      context: {},
      reasons,
    });

    expect(reasons.landed.has("789")).toBe(true);
    expect(reasons.journal).toHaveBeenCalledExactlyOnceWith("shortened", {
      id: "789",
    });
  });

  it("adds nothing to the entry when a lengthening throws before clearing", () => {
    registerClipAndNeighbour();
    vi.spyOn(helpers, "handleArrangementLengthening").mockImplementation(() => {
      throw new Error("boom");
    });

    const reasons = newClipReasons();

    expect(() => lengthen789(reasons)).toThrow("boom");
    expect(reasons.said.has("789")).toBe(false);
  });

  it("lets the error through when the lane can't be read back either", () => {
    const trackProps = registerClipAndNeighbour();

    vi.spyOn(helpers, "handleArrangementLengthening").mockImplementation(() => {
      trackProps.arrangement_clips = children("789");
      throw new Error("boom");
    });
    vi.spyOn(LaneLedger.prototype, "afterWrite").mockImplementation(() => {
      throw new Error("read failed");
    });

    const reasons = newClipReasons();

    expect(() => lengthen789(reasons)).toThrow("boom");
    expect(reasons.said.has("789")).toBe(false);
  });

  // read-clip rounds the length it reports, so a caller echoing it back is a
  // hair off the real one, on either side.
  it.each([
    { arrangementLengthBeats: 8, isAudioClip: false },
    { arrangementLengthBeats: 7.9996, isAudioClip: true },
    { arrangementLengthBeats: 8.0004, isAudioClip: true },
    { arrangementLengthBeats: 8.001, isAudioClip: false },
  ])(
    "does nothing when the target ($arrangementLengthBeats) is the current length or within rounding of it",
    ({ arrangementLengthBeats, isAudioClip }) => {
      const lengtheningSpy = vi.spyOn(helpers, "handleArrangementLengthening");
      const shorteningSpy = vi.spyOn(helpers, "handleArrangementShortening");
      const clip = createMockClip({ props: { start_time: 0, end_time: 8 } });

      const result = handleArrangementLengthOperation({
        clip,
        isAudioClip,
        arrangementLengthBeats,
        context: {},
        reasons: newClipReasons(),
      });

      expect(lengtheningSpy).not.toHaveBeenCalled();
      expect(shorteningSpy).not.toHaveBeenCalled();
      expect(result).toStrictEqual([]);
    },
  );
});

describe("shortensArrangementClip", () => {
  it.each([
    [0, 8, 4, true],
    [8, 16, 4, true],
    [8, 16, 8, false],
    [8, 16, 12, false],
    [8, 16, 7.9996, false],
    [8, 16, 7.999, false],
  ])(
    "for a clip from %s to %s asked for %s is %s",
    (start, end, length, expected) => {
      expect(shortensArrangementClip(start, end, length)).toBe(expected);
    },
  );
});

/**
 * Clip 789 (beats 0-8) on track 0 with a neighbour right after it (8-16).
 * @returns Track 0's properties, whose clip list a test can change
 */
function registerClipAndNeighbour(
  changes: { neighbourStart?: number; clipEnd?: number } = {},
): Record<string, unknown> {
  clearMockRegistry();
  mockNonExistentObjects();
  registerMockObject("live-set", {
    path: livePath.liveSet,
    properties: { signature_numerator: 4, signature_denominator: 4 },
  });

  const trackProps: Record<string, unknown> = {
    arrangement_clips: children("789", "neighbour"),
  };

  registerMockObject("track-0", {
    path: livePath.track(0),
    type: "Track",
    properties: trackProps,
  });
  registerMockObject("789", {
    path: livePath.track(0).arrangementClip(0),
    type: "Clip",
    properties: {
      is_arrangement_clip: 1,
      start_time: 0,
      end_time: changes.clipEnd ?? 8,
    },
  });
  registerMockObject("neighbour", {
    path: livePath.track(0).arrangementClip(1),
    type: "Clip",
    properties: { start_time: changes.neighbourStart ?? 8, end_time: 16 },
  });

  return trackProps;
}

/**
 * Lengthen clip 789 to 4 bars.
 * @param reasons - What each clip has to say, added to
 */
function lengthen789(reasons: ClipReasons): void {
  handleArrangementLengthOperation({
    clip: LiveAPI.from("789"),
    isAudioClip: false,
    arrangementLengthBeats: 16,
    context: {},
    reasons,
  });
}
