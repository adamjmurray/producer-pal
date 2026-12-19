// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { vi, type Mock } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  clearMockRegistry,
  lookupMockObject,
  registerMockObject,
  type RegisteredMockObject,
} from "#src/test/mocks/mock-registry.ts";

interface SplittingBaseMockOptions {
  path?: string;
}

/**
 * Setup basic clip mocks for splitting tests
 * @param clipId - The clip ID to mock
 * @param opts - Options
 */
export function setupSplittingClipBaseMocks(
  clipId: string,
  opts: SplittingBaseMockOptions = {},
): void {
  const { path = livePath.track(0).arrangementClip(0) } = opts;

  // Register the main clip with trackIndex property
  registerMockObject(clipId, {
    path,
    type: "Clip",
    properties: {
      track_index: 0,
    },
  });

  // Register the track. It reports its arrangement clips because the holding
  // area is recomputed from them per clip — a track that reports none would
  // hide a later clip staging onto an earlier one's leftovers.
  registerMockObject("track_0", {
    path: livePath.track(0),
    type: "Track",
    properties: {
      track_index: 0,
      arrangement_clips: ["id", clipId],
    },
  });

  // Register live_set for time signature
  registerMockObject("live_set", {
    path: "live_set",
    type: "Song",
    properties: {
      signature_numerator: 4,
      signature_denominator: 4,
    },
  });
}

/**
 * Add a clip to what the track reports as its arrangement clips.
 * @param trackMock - The track mock
 * @param clipId - Id of the clip to add
 */
export function addArrangementClip(
  trackMock: RegisteredMockObject,
  clipId: string,
): void {
  const clips = (trackMock.properties.arrangement_clips ?? []) as string[];

  trackMock.properties.arrangement_clips = [...clips, "id", clipId];
}

export interface SplittingClipProps {
  isMidi?: boolean;
  looping?: boolean;
  startTime?: number;
  endTime?: number;
  loopStart?: number;
  loopEnd?: number;
  endMarker?: number;
}

/**
 * Setup clip properties for splitting tests
 * @param clipId - The clip ID
 * @param clipProps - Clip properties
 */
export function setupSplittingClipGetMock(
  clipId: string,
  clipProps: SplittingClipProps = {},
): void {
  const {
    isMidi = true,
    looping = true,
    startTime = 0.0,
    endTime = 16.0,
    loopStart = 0.0,
    loopEnd = 4.0,
    endMarker = loopEnd,
  } = clipProps;

  // Look up the existing clip mock (registered by setupSplittingClipBaseMocks)
  const clip = lookupMockObject(clipId);

  if (!clip) {
    throw new Error(
      "Clip mock not found - ensure setupSplittingClipBaseMocks was called first",
    );
  }

  // Add clip properties to the existing mock
  Object.assign(clip.properties, {
    is_midi_clip: isMidi ? 1 : 0,
    is_audio_clip: isMidi ? 0 : 1,
    is_arrangement_clip: 1,
    looping: looping ? 1 : 0,
    start_time: startTime,
    end_time: endTime,
    loop_start: loopStart,
    loop_end: loopEnd,
    end_marker: endMarker,
    start_marker: 0.0,
  });

  // Override the get mock to return proper values
  clip.get.mockImplementation((prop: string) => {
    const props = clip.properties as Record<string, number>;

    if (prop in props) {
      return [props[prop] as number];
    }

    return [0];
  });
}

interface DuplicateCall {
  method: string;
  args: unknown[];
  id: string | undefined;
}

export interface SplittingCallState {
  duplicateCount: number;
  duplicateCalls: DuplicateCall[];
  trackMock: RegisteredMockObject;
}

/**
 * Create instance-level call mock for splitting operations.
 * Returns sequential "dup_N" IDs for duplicate_clip_to_arrangement calls.
 * @returns State object for tracking mock calls (includes trackMock for assertions)
 */
export function createSplittingCallMock(): SplittingCallState {
  // Look up the existing track mock (should be registered by setupSplittingClipBaseMocks)
  const trackMock = lookupMockObject("track_0", livePath.track(0));

  if (!trackMock) {
    throw new Error(
      "Track mock not found - ensure setupSplittingClipBaseMocks was called first",
    );
  }

  const state: SplittingCallState = {
    duplicateCount: 0,
    duplicateCalls: [],
    trackMock,
  };

  // Set up the call mock with stateful implementation
  trackMock.call.mockImplementation((method: string, ..._args: unknown[]) => {
    if (method === "duplicate_clip_to_arrangement") {
      state.duplicateCount++;
      const dupId = `dup_${state.duplicateCount}`;

      state.duplicateCalls.push({
        method,
        args: _args,
        id: dupId,
      });

      // Register the copy where it actually landed, and add it to the track:
      // a copy left behind by a failed split is what the next clip's holding
      // area has to clear. Trims are not modeled — reporting a copy longer than
      // it ends up only pushes the next holding area further right.
      const position = _args[1] as number;

      registerMockObject(dupId, {
        path: livePath.track(0).arrangementClip(1),
        type: "Clip",
        properties: {
          start_time: position,
          end_time: position + sourceLength(_args[0]),
        },
      });
      addArrangementClip(trackMock, dupId);

      return ["id", dupId];
    }

    if (method === "create_midi_clip") {
      return createTempClip();
    }

    return undefined;
  });

  return state;
}

/**
 * Register the holding-area clip `create_midi_clip` makes during a split.
 * @returns The new clip's id, in the shape Live returns
 */
function createTempClip(): string[] {
  registerMockObject("temp_1", {
    path: livePath.track(0).arrangementClip(1),
    type: "Clip",
  });

  return ["id", "temp_1"];
}

/**
 * How long the clip a duplicate was made from is, for placing the copy.
 * @param sourceId - The `id N` the duplicate was called with
 * @returns Length in beats, or 0 when the source isn't a registered mock
 */
function sourceLength(sourceId: unknown): number {
  const source = lookupMockObject(String(sourceId).replace(/^id /, ""));

  if (!source) {
    return 0;
  }

  const props = source.properties as Record<string, number | undefined>;

  return (props.end_time ?? 0) - (props.start_time ?? 0);
}

/**
 * Setup all mocks for a clip splitting test.
 * Works for all clip types (looped/unlooped, MIDI/audio).
 * @param clipId - The clip ID
 * @param clipProps - Clip properties
 * @returns State object for tracking calls
 */
export function setupClipSplittingMocks(
  clipId: string,
  clipProps: SplittingClipProps = {},
): { callState: SplittingCallState } {
  clearMockRegistry();
  setupSplittingClipBaseMocks(clipId);
  setupSplittingClipGetMock(clipId, clipProps);
  const callState = createSplittingCallMock();

  return { callState };
}

export const SPLIT_CLIP_ID = "clip_1";

/**
 * A session clip, which an arrangement split refuses.
 * @returns The clip mock
 */
export function registerSessionClip(): RegisteredMockObject {
  return registerMockObject("session_clip", {
    path: livePath.track(0).clipSlot(0).clip(),
    type: "Clip",
    properties: { is_arrangement_clip: 0, is_midi_clip: 1 },
  });
}

interface SplitTestFixture {
  clipId: string;
  callState: SplittingCallState;
  mockClip: LiveAPI;
  clips: LiveAPI[];
}

/**
 * Setup mocks and the performSplitting arguments for a single-clip split test.
 * @param clipProps - Clip properties
 * @returns The clip id, call-tracking state, and the clip/clips arguments
 */
export function setupSplitTest(
  clipProps: SplittingClipProps = {},
): SplitTestFixture {
  const { callState } = setupClipSplittingMocks(SPLIT_CLIP_ID, clipProps);
  const mockClip = LiveAPI.from(`id ${SPLIT_CLIP_ID}`);

  return { clipId: SPLIT_CLIP_ID, callState, mockClip, clips: [mockClip] };
}

/**
 * Register a second arrangement clip on track 0, beside the first.
 * @param clipId - Id for the clip
 * @param props - Where the clip sits
 * @returns The clip
 */
export function registerSecondArrangementClip(
  clipId: string,
  props: SplittingClipProps,
): LiveAPI {
  registerMockObject(clipId, {
    path: livePath.track(0).arrangementClip(1),
    type: "Clip",
    properties: { track_index: 0 },
  });
  setupSplittingClipGetMock(clipId, props);

  return LiveAPI.from(`id ${clipId}`);
}

/**
 * Make one duplicate call throw, the way a Live API error surfaces in V8,
 * while the calls around it still register their copies. Unlike
 * {@link overrideWithDuplicateCounter}, the copies stay on the track — which is
 * what a later clip's holding area has to account for.
 * @param trackMock - The track mock
 * @param nth - 1-based duplicate call that throws
 */
export function throwOnNthDuplicate(
  trackMock: RegisteredMockObject,
  nth: number,
): void {
  const inner = trackMock.call.getMockImplementation() as (
    method: string,
    ...args: unknown[]
  ) => unknown;
  let count = 0;

  trackMock.call.mockImplementation((method: string, ...args: unknown[]) => {
    if (method === "duplicate_clip_to_arrangement") {
      count++;

      if (count === nth) {
        throw new Error("Live refused the duplicate");
      }
    }

    return inner(method, ...args);
  });
}

interface DuplicateCounter {
  count: number;
}

/**
 * Replace the track's call mock with a bare duplicate counter that returns
 * sequential "dup_N" ids without registering the duplicates.
 * @param trackMock - The track mock to override
 * @param opts - Options
 * @param opts.failOnDuplicate - 1-based duplicate call that returns the
 *   non-existent id "0" (Live's silent-failure signal) instead of a clip
 * @param opts.throwOnDuplicate - 1-based duplicate call that throws, the way a
 *   Live API error surfaces in V8
 * @returns Counter whose `count` tracks duplicate_clip_to_arrangement calls
 */
export function overrideWithDuplicateCounter(
  trackMock: RegisteredMockObject,
  opts: { failOnDuplicate?: number; throwOnDuplicate?: number } = {},
): DuplicateCounter {
  const counter: DuplicateCounter = { count: 0 };

  trackMock.call.mockImplementation((method: string) => {
    if (method === "duplicate_clip_to_arrangement") {
      counter.count++;

      if (counter.count === opts.throwOnDuplicate) {
        throw new Error("Live API error");
      }

      if (counter.count === opts.failOnDuplicate) {
        return ["id", "0"];
      }

      return ["id", `dup_${counter.count}`];
    }

    if (method === "create_midi_clip") {
      return createTempClip();
    }

    return undefined;
  });

  return counter;
}

/**
 * Register fresh arrangement clips and make the track's rescan return them.
 * @param trackMock - The track mock whose arrangement_clips are rescanned
 * @param freshClips - [id, start_time] pairs, in arrangement-clip index order
 */
export function mockArrangementClipsRescan(
  trackMock: RegisteredMockObject,
  freshClips: Array<[string, number]>,
): void {
  for (const [index, [id, startTime]] of freshClips.entries()) {
    registerMockObject(id, {
      path: livePath.track(0).arrangementClip(index),
      type: "Clip",
      properties: { start_time: startTime },
    });
  }

  trackMock.get.mockImplementation((prop: string) =>
    prop === "arrangement_clips"
      ? freshClips.flatMap(([id]) => ["id", id])
      : [0],
  );
}

/**
 * Run a split with every Live call on the track costing a second, so a deadline
 * measured in milliseconds runs out partway through.
 * @param trackMock - The track mock whose calls should cost time
 * @param body - The performSplitting call to run
 */
export function withEachLiveCallCostingASecond(
  trackMock: RegisteredMockObject,
  body: () => void,
): void {
  withEachMockCallCostingASecond(trackMock.call, body);
}

/**
 * Run a split with every property read on a clip costing a second. A clip no
 * split point falls inside makes no Live calls at all, so its own reads are the
 * only clock a deadline has while that clip is measured.
 * @param clipId - The clip whose reads should cost time
 * @param body - The performSplitting call to run
 */
export function withEachClipReadCostingASecond(
  clipId: string,
  body: () => void,
): void {
  const clip = lookupMockObject(clipId);

  if (!clip) {
    throw new Error(`Clip mock ${clipId} not found`);
  }

  withEachMockCallCostingASecond(clip.get, body);
}

/**
 * Charge a second of fake time to every call of one mock, for one body.
 * @param mock - The mock to charge for
 * @param body - What to run
 */
function withEachMockCallCostingASecond(mock: Mock, body: () => void): void {
  const inner = mock.getMockImplementation() as (...args: unknown[]) => unknown;

  vi.useFakeTimers({ now: 0 });

  try {
    mock.mockImplementation((...args: unknown[]) => {
      vi.advanceTimersByTime(1000);

      return inner(...args);
    });

    body();
  } finally {
    vi.useRealTimers();
  }
}
