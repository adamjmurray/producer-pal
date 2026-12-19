// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Splitting with nowhere to say what happened to a clip, and what a clip that
// failed to split does to the call's warnings and staging.

import { describe, expect, it } from "vitest";
import { capturedWarnings } from "#src/shared/max/v8-warning-capture.ts";
import { type RegisteredMockObject } from "#src/test/mocks/mock-registry.ts";
import {
  ARRANGEMENT_SPLIT_MODE,
  performSplitting,
} from "#src/tools/shared/arrangement/arrangement-splitting.ts";
import {
  addArrangementClip,
  overrideWithDuplicateCounter,
  registerSecondArrangementClip,
  setupClipSplittingMocks,
  throwOnNthDuplicate,
  withEachLiveCallCostingASecond,
} from "../helpers/arrangement-splitting-test-helpers.ts";

/** 12 beats from beat 100, so a split at 104 and 108 makes three pieces. */
const TWELVE_BEAT_AT_100 = {
  looping: true,
  startTime: 100,
  endTime: 112,
  loopEnd: 4,
} as const;

/** 8 beats from beat 100: one split point makes two pieces. */
const EIGHT_BEAT_AT_100 = { ...TWELVE_BEAT_AT_100, endTime: 108 } as const;

/**
 * Two 8-beat clips on track 0, from beat 100 and from beat 200.
 * @returns The call's mock state and the two clips
 */
function twoClipsOnOneTrack(): {
  callState: ReturnType<typeof setupClipSplittingMocks>["callState"];
  first: LiveAPI;
  second: LiveAPI;
} {
  const { callState } = setupClipSplittingMocks("clip_1", EIGHT_BEAT_AT_100);
  const first = LiveAPI.from("id clip_1");
  const second = registerSecondArrangementClip("clip_2", {
    ...EIGHT_BEAT_AT_100,
    startTime: 200,
    endTime: 208,
  });

  addArrangementClip(callState.trackMock, "clip_2");

  return { callState, first, second };
}

/**
 * Where the clip was found with no track, as when Live reports no index for it.
 * @param clip - The clip
 */
function withoutTrack(clip: LiveAPI): void {
  Object.defineProperty(clip, "trackIndex", { get: () => null });
}

/**
 * @param calls - The track's mock calls
 * @returns The arrangement positions every duplicate targeted, in call order
 */
function dupPositions(calls: unknown[][]): number[] {
  return calls
    .filter((call) => call[0] === "duplicate_clip_to_arrangement")
    .map((call) => call[2] as number);
}

describe("performSplitting with nowhere to say what happened", () => {
  it("skips a clip with no track without saying so, and without failing", () => {
    setupClipSplittingMocks("clip_1", EIGHT_BEAT_AT_100);

    const clip = LiveAPI.from("id clip_1");

    withoutTrack(clip);

    expect(() =>
      performSplitting([clip], [104], [clip], {}, ARRANGEMENT_SPLIT_MODE),
    ).not.toThrow();
  });

  it.each([
    ["Live refuses a copy", { failOnDuplicate: 2 }],
    ["a step throws", { throwOnDuplicate: 2 }],
  ])("puts the rest back whole when %s, saying nothing", (_what, failure) => {
    const { callState } = setupClipSplittingMocks("clip_1", TWELVE_BEAT_AT_100);
    const clip = LiveAPI.from("id clip_1");

    overrideWithDuplicateCounter(callState.trackMock, failure);

    expect(() =>
      performSplitting([clip], [104, 108], [clip], {}, ARRANGEMENT_SPLIT_MODE),
    ).not.toThrow();
    expect(dupPositions(callState.trackMock.call.mock.calls).at(-1)).toBe(104);
  });

  it("goes on to the next clip when a clip's split throws, saying nothing", () => {
    const { callState } = setupClipSplittingMocks("clip_1", EIGHT_BEAT_AT_100);
    const first = LiveAPI.from("id clip_1");
    const second = registerSecondArrangementClip("clip_2", EIGHT_BEAT_AT_100);

    overrideWithDuplicateCounter(callState.trackMock, { throwOnDuplicate: 1 });

    expect(() =>
      performSplitting(
        [first, second],
        [104],
        [first, second],
        {},
        ARRANGEMENT_SPLIT_MODE,
      ),
    ).not.toThrow();
  });

  it("puts the rest back whole when time runs out, saying nothing", () => {
    const { callState } = setupClipSplittingMocks("clip_1", TWELVE_BEAT_AT_100);
    const clip = LiveAPI.from("id clip_1");

    withEachLiveCallCostingASecond(callState.trackMock, () => {
      performSplitting(
        [clip],
        [104, 108],
        [clip],
        { deadline: 1500 },
        ARRANGEMENT_SPLIT_MODE,
      );
    });

    // Where the cut stopped, from there on goes back as one clip.
    expect(dupPositions(callState.trackMock.call.mock.calls).at(-1)).toBe(104);
  });

  it("leaves no copy to delete when the copy itself threw", () => {
    const { callState } = setupClipSplittingMocks("clip_1", TWELVE_BEAT_AT_100);
    const clip = LiveAPI.from("id clip_1");

    // The 2nd duplicate is the middle segment's work copy.
    throwOnNthDuplicate(callState.trackMock, 2);
    performSplitting([clip], [104, 108], [clip], {}, ARRANGEMENT_SPLIT_MODE);

    expect(
      callState.trackMock.call.mock.calls.filter((c) => c[0] === "delete_clip"),
    ).toStrictEqual([
      ["delete_clip", "id temp_1"],
      ["delete_clip", "id temp_1"],
      ["delete_clip", "id dup_1"],
    ]);
  });
});

describe("performSplitting staging several clips on one track", () => {
  it("stages the next clip clear of every work copy the one before made", () => {
    const { callState, first, second } = twoClipsOnOneTrack();

    // Each clip's one cut makes 2 pieces, so its copies span 2 * (8 + 4).
    performSplitting(
      [first, second],
      [104, 204],
      [first, second],
      {},
      ARRANGEMENT_SPLIT_MODE,
    );

    const [firstStage, , secondStage] = dupPositions(
      callState.trackMock.call.mock.calls,
    ) as [number, number, number];
    // The track ends at 208, so the first holding area is the gap past it.
    const gap = firstStage - 208;

    expect(secondStage).toBe(firstStage + 2 * (8 + 4) + gap);
  });
});

describe("performSplitting when a clip is skipped", () => {
  /**
   * A call over clip_1 (beats 100-108) and clip_2 (200-208), cut at 104, 150
   * and 204: 150 falls in neither clip.
   * @param breakFirst - Stops clip_1 from being cut, given the clip and track
   */
  function cutBothClips(
    breakFirst: (first: LiveAPI, track: RegisteredMockObject) => void,
  ): void {
    const { callState, first, second } = twoClipsOnOneTrack();

    breakFirst(first, callState.trackMock);

    performSplitting(
      [first, second],
      [104, 150, 204],
      [first, second],
      {},
      ARRANGEMENT_SPLIT_MODE,
    );
  }

  it("says nothing of the positions when a clip was never measured against them", () => {
    cutBothClips(withoutTrack);

    expect(capturedWarnings()).toStrictEqual([]);
  });

  it("still names a position no clip holds when Live refused the first clip's copy", () => {
    // The first clip was measured against every position; only its copy failed.
    cutBothClips((_first, track) => {
      const inner = track.call.getMockImplementation() as (
        ...args: unknown[]
      ) => unknown;
      let duplicates = 0;

      track.call.mockImplementation((method: string, ...args: unknown[]) =>
        method === "duplicate_clip_to_arrangement" && duplicates++ === 0
          ? ["id", "0"]
          : inner(method, ...args),
      );
    });

    expect(capturedWarnings()).toStrictEqual([
      "arrangementSplit cut nothing at 38|3: no clip in the call spans it.",
    ]);
  });
});
