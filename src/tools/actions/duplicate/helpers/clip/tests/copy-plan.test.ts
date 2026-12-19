// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// How far a copy clears is how long it comes out: a looped session clip's
// pre-roll counts, so a spare is never left where such a copy lands.

import { describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import { copySpanBeats, recreatedCutShort } from "../plan/copy-plan.ts";

const CLIP_PATH = livePath.track(0).clipSlot(0).clip();

/**
 * A looped MIDI session clip: a 4-beat loop with 4 beats of pre-roll.
 * @returns A handle on the clip
 */
function loopedWithPreRoll(): LiveAPI {
  registerMockObject("clip", {
    path: CLIP_PATH,
    properties: {
      is_midi_clip: 1,
      is_arrangement_clip: 0,
      looping: 1,
      length: 4,
      start_marker: 0,
      loop_start: 4,
      loop_end: 8,
    },
  });

  return LiveAPI.from(CLIP_PATH);
}

/**
 * A 4-beat MIDI clip on a take lane.
 * @returns A handle on the clip
 */
function takeLaneClip(): LiveAPI {
  const path = livePath.track(0).takeLane(0).arrangementClip(0);

  registerMockObject("take", {
    path,
    properties: {
      is_midi_clip: 1,
      is_arrangement_clip: 1,
      start_time: 0,
      end_time: 4,
      length: 4,
    },
  });

  return LiveAPI.from(path);
}

/**
 * A 4-beat MIDI clip on the main lane.
 * @returns A handle on the clip
 */
function mainLaneClip(): LiveAPI {
  const path = livePath.track(0).arrangementClip(0);

  registerMockObject("main", {
    path,
    properties: {
      is_midi_clip: 1,
      is_arrangement_clip: 1,
      start_time: 0,
      end_time: 4,
      length: 4,
    },
  });

  return LiveAPI.from(path);
}

/**
 * A 4-beat audio clip on a take lane, of a sample 8 beats long at 120 bpm.
 * @returns A handle on the clip
 */
function audioTakeClip(): LiveAPI {
  const path = livePath.track(0).takeLane(0).arrangementClip(2);

  registerMockObject("audio-take", {
    path,
    properties: {
      is_midi_clip: 0,
      is_audio_clip: 1,
      is_arrangement_clip: 1,
      start_time: 0,
      end_time: 4,
      length: 4,
      sample_length: 4 * 48000,
      sample_rate: 48000,
    },
  });
  registerMockObject("live-set", {
    path: livePath.liveSet,
    properties: { tempo: 120 },
  });

  return LiveAPI.from(path);
}

describe("copySpanBeats", () => {
  it("counts a looped session clip's pre-roll in a plain copy", () => {
    expect(copySpanBeats(loopedWithPreRoll(), undefined, 4, 4, false)).toBe(8);
  });

  it("is the length asked for when one is", () => {
    expect(copySpanBeats(loopedWithPreRoll(), "1bar", 4, 4, false)).toBe(4);
  });

  // Re-created at its own length, then resized: only the main lane clears
  // ahead of a clip that grows.
  it("is a take's own length on a take lane, whatever was asked", () => {
    expect(copySpanBeats(takeLaneClip(), "4bar", 4, 4, true)).toBe(4);
  });

  it("is the longer of a take's length and the one asked on the main lane", () => {
    expect(copySpanBeats(takeLaneClip(), "4bar", 4, 4, false)).toBe(16);
    expect(copySpanBeats(takeLaneClip(), "1bar", 4, 4, false)).toBe(4);
  });

  // A copy asked for less than the clip is cut to that before it is made, so it
  // clears no more than that.
  it("is the length asked for when a take is cut short, on either lane", () => {
    expect(copySpanBeats(takeLaneClip(), "n/4", 4, 4, true)).toBe(1);
    expect(copySpanBeats(takeLaneClip(), "n/4", 4, 4, false)).toBe(1);
  });

  it("is the whole sample's length for audio copied to a take lane", () => {
    // 4 seconds at 120 bpm is 8 beats, whatever is asked
    expect(copySpanBeats(audioTakeClip(), "n/4", 4, 4, true)).toBe(8);
    expect(copySpanBeats(audioTakeClip(), "n/4", 4, 4, true, "1|2")).toBe(8);
    expect(copySpanBeats(audioTakeClip(), "4bar", 4, 4, true)).toBe(8);
    expect(copySpanBeats(audioTakeClip(), "n/4", 4, 4, false)).toBe(1);
  });

  it("is the length asked for when a main-lane clip is copied to a lane", () => {
    expect(copySpanBeats(mainLaneClip(), "n/4", 4, 4, true)).toBe(1);
    expect(copySpanBeats(mainLaneClip(), "2bar", 4, 4, true)).toBe(8);
  });
});

describe("recreatedCutShort", () => {
  it("is true for a re-created copy asked for less than the clip", () => {
    expect(recreatedCutShort(takeLaneClip(), "n/4", 4, 4, false)).toBe(true);
    expect(recreatedCutShort(mainLaneClip(), "n/4", 4, 4, true)).toBe(true);
    expect(recreatedCutShort(loopedWithPreRoll(), "n/4", 4, 4, true)).toBe(
      true,
    );
  });

  // A session clip is re-created at its loop length, not with its pre-roll.
  it("measures a session clip against its loop length", () => {
    expect(recreatedCutShort(loopedWithPreRoll(), "1bar", 4, 4, true)).toBe(
      false,
    );
    expect(recreatedCutShort(loopedWithPreRoll(), "2bar", 4, 4, true)).toBe(
      false,
    );
  });

  // Live makes an audio clip on a lane the whole sample long, so it can't be
  // made from a cut piece.
  it("is false for audio copied to a take lane, true when promoted", () => {
    expect(recreatedCutShort(audioTakeClip(), "n/4", 4, 4, true)).toBe(false);
    expect(recreatedCutShort(audioTakeClip(), "n/4", 4, 4, false)).toBe(true);
  });

  it("is false at the clip's own length, past it, or with none asked", () => {
    expect(recreatedCutShort(takeLaneClip(), "1bar", 4, 4, false)).toBe(false);
    expect(recreatedCutShort(takeLaneClip(), "2bar", 4, 4, false)).toBe(false);
    expect(recreatedCutShort(takeLaneClip(), undefined, 4, 4, false)).toBe(
      false,
    );
  });

  it("is false for a copy Live's own duplicate makes", () => {
    expect(recreatedCutShort(mainLaneClip(), "n/4", 4, 4, false)).toBe(false);
  });

  it("is false for a clip that can't be read", () => {
    registerMockObject("blank", {
      path: livePath.track(0).takeLane(0).arrangementClip(1),
      properties: { is_arrangement_clip: 1 },
    });

    expect(
      recreatedCutShort(
        LiveAPI.from(livePath.track(0).takeLane(0).arrangementClip(1)),
        "n/4",
        4,
        4,
        false,
      ),
    ).toBe(false);
  });
});
