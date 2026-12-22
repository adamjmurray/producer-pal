// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// An audio copy onto a take lane is made the whole file long, so it can cut a
// later source of its call that the finished copy never reaches. How far it
// clears can't be known first, so a later source anywhere past it on that lane
// refuses the call.

import { describe, expect, it } from "vitest";
import "../duplicate-mocks-test-helpers.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  lookupMockObject,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { duplicate } from "#src/tools/actions/duplicate/duplicate.ts";
import {
  duplicateToLanes,
  registerLiveSet,
} from "#src/tools/actions/duplicate/helpers/duplicate-take-lane-test-helpers.ts";
import { registerTakeLaneTrack } from "#src/tools/shared/arrangement/tests/helpers/take-lane-test-helpers.ts";

/**
 * The refusal for an audio lane copy that may cut another source.
 * @param destination - Where the copy was headed
 * @param victim - The source it could cut, as the call named it
 * @returns The error message
 */
function couldCut(destination: string, victim: string): string {
  return (
    `a copy to "${destination}" is audio onto a take lane, which clears the ` +
    `lane past the copy's end, and could cut ${victim}, another source of ` +
    "this call; list it before this one, or duplicate it in its own call first"
  );
}

// What makes a clip audio with a sample to re-create it from.
const AUDIO = {
  is_midi_clip: 0,
  is_audio_clip: 1,
  file_path: "/s/loop.wav",
  warping: 1,
  warp_mode: 0,
  looping: 0,
  loop_start: 0,
  loop_end: 16,
  start_marker: 0,
  end_marker: 16,
  signature_numerator: 4,
  signature_denominator: 4,
  sample_length: 16 * 48000,
  sample_rate: 48000,
};

/**
 * A 4-bar clip on track 0's main lane at bar 1, and track 0 with one take lane.
 * @param isMidi - Whether the main-lane clip is MIDI
 * @param laneClip - The clip already on the take lane, registered as "clipB"
 * @param laneClip.start - Its start, in beats
 * @param laneClip.end - Its end, in beats
 */
function setUp(isMidi: 0 | 1, laneClip: { start: number; end: number }): void {
  registerLiveSet();
  registerMockObject("clipA", {
    path: livePath.track(0).arrangementClip(0),
    properties: {
      ...(isMidi === 1 ? { is_midi_clip: 1 } : AUDIO),
      is_arrangement_clip: 1,
      start_time: 0,
      end_time: 16,
      length: 16,
    },
  });
  registerMockObject("clipB", {
    path: livePath.track(0).takeLane(0).arrangementClip(0),
    properties: {
      is_midi_clip: 1,
      is_arrangement_clip: 1,
      start_time: laneClip.start,
      end_time: laneClip.end,
      length: laneClip.end - laneClip.start,
    },
  });
  registerTakeLaneTrack({
    trackIndex: 0,
    initialLanes: 1,
    hasMidiInput: isMidi,
  });
}

/**
 * Copy A onto the take lane at bar 5 for 2 bars, and B to track 1.
 * @param id - The sources, in order
 * @param toPath - Their destinations
 * @returns The call
 */
function copyBoth(id: string, toPath: string): Promise<unknown> {
  return duplicate({ type: "clip", id, toPath, arrangementLength: "2bar" });
}

describe("duplicate - an audio copy onto a take lane and a later source", () => {
  it("refuses when a later source sits past the copy's end on that lane", async () => {
    setUp(0, { start: 36, end: 56 });

    await expect(copyBoth("clipA,clipB", "t0/l0[5|1],t1[1|1]")).rejects.toThrow(
      couldCut("t0/l0[5|1]", 'id "clipB"'),
    );

    expect(
      lookupMockObject(undefined, livePath.track(0).takeLane(0))?.call,
    ).not.toHaveBeenCalledWith(
      "create_audio_clip",
      expect.anything(),
      expect.anything(),
    );
  });

  it("doesn't refuse a MIDI copy that ends before the later source", async () => {
    setUp(1, { start: 36, end: 56 });

    await expect(
      copyBoth("clipA,clipB", "t0/l0[5|1],t1[1|1]"),
    ).resolves.toHaveLength(2);
  });

  it("doesn't refuse when the later source ends before the copy starts", async () => {
    setUp(0, { start: 0, end: 8 });

    await expect(
      copyBoth("clipA,clipB", "t0/l0[5|1],t1[1|1]"),
    ).resolves.toHaveLength(2);
  });

  it("doesn't refuse when the source on the lane is listed first", async () => {
    setUp(0, { start: 36, end: 56 });

    await expect(
      copyBoth("clipB,clipA", "t1[1|1],t0/l0[5|1]"),
    ).resolves.toHaveLength(2);
  });

  it("refuses a lane of audio copied onto a later source lane, short of its clips", async () => {
    registerLiveSet();
    registerTakeLaneTrack({
      trackIndex: 0,
      initialLanes: 2,
      hasMidiInput: 0,
      initialLaneClips: [[{ start: 0, end: 4 }], [{ start: 8, end: 12 }]],
    });
    registerTakeLaneTrack({ trackIndex: 1 });

    const lane = lookupMockObject(undefined, livePath.track(0).takeLane(0));
    const [, clipId] = lane!.properties.arrangement_clips as string[];

    Object.assign(lookupMockObject(clipId)!.properties, AUDIO);

    await expect(
      duplicateToLanes({ path: "t0/l0,t0/l1", toPath: "t0/l1,t1/l0" }),
    ).rejects.toThrow(couldCut("t0/l1", 'path "t0/l1"'));
  });
});
