// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// The batch loop itself: every call site in src/ passes one clip, so nothing
// else here proves that a second one is split, skipped on the deadline, or
// rescanned.

import { describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import {
  ARRANGEMENT_SPLIT_MODE,
  performSplitting,
  startSplitting,
} from "#src/tools/shared/arrangement/arrangement-splitting.ts";
import {
  addArrangementClip,
  mockArrangementClipsRescan,
  setupClipSplittingMocks,
  setupSplittingClipGetMock,
  withEachClipReadCostingASecond,
  withEachLiveCallCostingASecond,
  type SplittingCallState,
} from "../helpers/arrangement-splitting-test-helpers.ts";
import { capturedWarnings } from "#src/shared/max/v8-warning-capture.ts";

const HOLDING_AREA = {} as const;

/**
 * Two 16-beat clips on track 0, at beats 0 and 32. Split points [8, 40] give
 * each exactly one cut — the other point falls outside that clip — so no clip
 * reaches the per-segment deadline check and the batch loop is what's under
 * test.
 * @returns Call-tracking state and the two performSplitting clip arguments
 */
function setupBatchSplitTest(): {
  callState: SplittingCallState;
  arrangementClips: LiveAPI[];
  clips: LiveAPI[];
} {
  const { callState } = setupClipSplittingMocks("clip_1", { endTime: 16.0 });

  // Well past the duplicates the call mock registers at arrangement_clips 1.
  registerMockObject("clip_2", {
    path: livePath.track(0).arrangementClip(5),
    type: "Clip",
    properties: { track_index: 0 },
  });
  setupSplittingClipGetMock("clip_2", { startTime: 32.0, endTime: 48.0 });
  addArrangementClip(callState.trackMock, "clip_2");

  const arrangementClips = [
    LiveAPI.from("id clip_1"),
    LiveAPI.from("id clip_2"),
  ];

  return { callState, arrangementClips, clips: [...arrangementClips] };
}

/**
 * Where a clip's split staged its copy of the original.
 * @param callState - The call-tracking state
 * @param clipId - The clip whose split to look up
 * @returns Position in beats, or undefined if that clip was never staged
 */
function holdingStartFor(
  callState: SplittingCallState,
  clipId: string,
): number | undefined {
  return callState.duplicateCalls.find(
    (call) => call.args[0] === `id ${clipId}`,
  )?.args[1] as number | undefined;
}

/**
 * The right edge of the last copy a clip's split made, holding area included.
 * @param callState - The call-tracking state
 * @param clipId - The clip whose split made the copies
 * @returns Position in beats past the furthest copy
 */
function lastDuplicateEnd(
  callState: SplittingCallState,
  clipId: string,
): number {
  const start = holdingStartFor(callState, clipId) as number;

  // 16-beat clips: the source copy sits at the holding start, and the middle
  // segments follow it at clipLength + 4 apart.
  return start + 16;
}

/**
 * Splits under the 1.5s budget the timeout tests run out of.
 * @param arrangementClips - The track's arrangement clips
 * @param splitPoints - Positions in beats to cut at
 * @param clips - The clips to split
 */
function splitOnDeadline(
  arrangementClips: LiveAPI[],
  splitPoints: number[],
  clips: LiveAPI[],
): void {
  performSplitting(
    arrangementClips,
    splitPoints,
    clips,
    { ...HOLDING_AREA, deadline: 1500 },
    ARRANGEMENT_SPLIT_MODE,
  );
}

/**
 * Cut every clip in one run, then let the run say what the call cut nothing of.
 * @param arrangementClips - The clips to cut
 * @param splitPoints - Positions in beats to cut at
 */
function cutEachThenFinish(
  arrangementClips: LiveAPI[],
  splitPoints: number[],
): void {
  const run = startSplitting(splitPoints, HOLDING_AREA, ARRANGEMENT_SPLIT_MODE);

  for (const clip of arrangementClips) {
    run.cut(clip);
  }

  run.finish(arrangementClips.length);
}

/**
 * The loop stopped after clip_1, and clip_2 was never staged. It warns of
 * nothing: update-clip gives each clip left its own entry.
 * @param callState - The call-tracking state
 */
function expectStoppedAfterFirstClip(callState: SplittingCallState): void {
  expect(capturedWarnings()).not.toContainEqual(
    expect.stringContaining("Ran out of time"),
  );
  expect(holdingStartFor(callState, "clip_2")).toBeUndefined();
}

describe("performSplitting across a batch of clips", () => {
  it("splits every clip, not just the first", () => {
    const { callState, arrangementClips, clips } = setupBatchSplitTest();

    performSplitting(
      arrangementClips,
      [8, 40],
      clips,
      HOLDING_AREA,
      ARRANGEMENT_SPLIT_MODE,
    );

    // Each clip's own copy to the holding area: the first thing its split does.
    expect(holdingStartFor(callState, "clip_1")).toBe(148);

    // Past every copy clip_1's split left behind, not the same place clip_1
    // staged at: a shared start would put this clip on top of those copies.
    expect(holdingStartFor(callState, "clip_2")).toBeGreaterThan(
      lastDuplicateEnd(callState, "clip_1"),
    );
  });

  it("leaves the clips after the stop uncut when time runs out between them", () => {
    const { callState, arrangementClips, clips } = setupBatchSplitTest();

    // The budget is gone by the time the first clip is done, so the loop stops
    // before starting the second.
    withEachLiveCallCostingASecond(callState.trackMock, () => {
      splitOnDeadline(arrangementClips, [8, 40], clips);
    });

    expectStoppedAfterFirstClip(callState);

    // Beat 40 is inside clip_2, which the stop never reached. Calling it a
    // position that cut nothing would send the caller to re-run without it.
    expect(capturedWarnings()).not.toContainEqual(
      expect.stringContaining("cut nothing at"),
    );
  });

  it("does not call the split points a miss when time runs out", () => {
    const { callState, arrangementClips, clips } = setupBatchSplitTest();

    // Beat 40 is inside clip_2 only, so clip_1 is measured and missed. The
    // budget is gone by the time it is done, so clip_2 is never looked at and
    // nothing is cut. Reading clip_1 is the only clock: a clip no point falls
    // inside makes no Live calls.
    withEachClipReadCostingASecond("clip_1", () => {
      splitOnDeadline(arrangementClips, [40], clips);
    });

    expectStoppedAfterFirstClip(callState);

    // Beat 40 is inside clip_2, so "no split point falls inside any of the
    // clips" is false, and it would send the caller to move a position that
    // the warning above it just told them to re-run as is.
    expect(capturedWarnings()).not.toContainEqual(
      expect.stringContaining("cut nothing"),
    );
  });

  it("replaces both clips with the pieces the rescan finds", () => {
    const { callState, arrangementClips, clips } = setupBatchSplitTest();

    mockArrangementClipsRescan(callState.trackMock, [
      ["piece_a", 0],
      ["piece_b", 8],
      ["piece_c", 32],
      ["piece_d", 40],
    ]);

    performSplitting(
      arrangementClips,
      [8, 40],
      clips,
      HOLDING_AREA,
      ARRANGEMENT_SPLIT_MODE,
    );

    // Each range picks up only its own pieces, and each stale clip is replaced
    // where it stood.
    expect(clips.map((clip) => clip.id)).toStrictEqual([
      "piece_a",
      "piece_b",
      "piece_c",
      "piece_d",
    ]);
  });
});

describe("startSplitting, one clip at a time", () => {
  it("cuts the clips it is handed, and finds each one's own pieces", () => {
    const { callState, arrangementClips } = setupBatchSplitTest();

    mockArrangementClipsRescan(callState.trackMock, [
      ["piece_a", 0],
      ["piece_b", 8],
      ["piece_c", 32],
      ["piece_d", 40],
    ]);

    const run = startSplitting([8, 40], HOLDING_AREA, ARRANGEMENT_SPLIT_MODE);
    const [first, second] = arrangementClips as [LiveAPI, LiveAPI];

    // Nothing is cut yet, so there are no pieces to find.
    expect(run.piecesOf(first)).toStrictEqual([]);

    run.cut(first);

    expect([...run.ranges.keys()]).toStrictEqual(["clip_1"]);
    expect(run.piecesOf(first).map((piece) => piece.id)).toStrictEqual([
      "piece_a",
      "piece_b",
    ]);
    expect(run.piecesOf(second)).toStrictEqual([]);

    run.cut(second);

    expect(run.piecesOf(second).map((piece) => piece.id)).toStrictEqual([
      "piece_c",
      "piece_d",
    ]);
  });

  it("says what a position cut nothing of once every clip has been measured", () => {
    const { arrangementClips } = setupBatchSplitTest();

    // 8 falls inside clip_1 only, and 100 inside neither.
    cutEachThenFinish(arrangementClips, [8, 100]);

    expect(capturedWarnings()).toStrictEqual([
      expect.stringContaining("arrangementSplit cut nothing at"),
    ]);
  });

  it("blames only the missed position when Live refuses the clip one landed in", () => {
    const { callState, arrangementClips } = setupBatchSplitTest();

    callState.trackMock.call.mockImplementation((method: string) =>
      method === "duplicate_clip_to_arrangement" ? ["id", "0"] : undefined,
    );
    // 8 falls inside clip_1, whose copy Live refuses, and 100 inside neither.
    cutEachThenFinish(arrangementClips, [8, 100]);

    expect(capturedWarnings()).toStrictEqual([
      "arrangementSplit cut nothing at 26|1: no clip in the call spans it.",
    ]);
  });

  it("says nothing of the call while a clip it set out to cut hasn't been measured", () => {
    const { arrangementClips } = setupBatchSplitTest();
    const run = startSplitting([100], HOLDING_AREA, ARRANGEMENT_SPLIT_MODE);

    run.cut(arrangementClips[0] as LiveAPI);
    run.finish(arrangementClips.length);

    expect(capturedWarnings()).toStrictEqual([]);
  });

  it("says nothing of the call when it has no clips to cut", () => {
    setupBatchSplitTest();

    // No clip was cut, so no position can be blamed for cutting nothing.
    cutEachThenFinish([], [8]);

    expect(capturedWarnings()).toStrictEqual([]);
  });
});
