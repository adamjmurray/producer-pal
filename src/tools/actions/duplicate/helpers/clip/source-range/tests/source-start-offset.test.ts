// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import { copySpanBeats } from "../../plan/copy-plan.ts";
import {
  rangeCopyLengthBeats,
  refuseUnreadableSourceStart,
  sourceStartOffset,
} from "../source-start-offset.ts";

const CLIP_PATH = livePath.track(0).clipSlot(0).clip();

/**
 * A MIDI session clip.
 * @param properties - Its markers, over an unlooped 8-beat clip
 * @returns A handle on the clip
 */
function sessionClip(properties: Record<string, unknown> = {}): LiveAPI {
  registerMockObject("clip", {
    path: CLIP_PATH,
    properties: {
      is_midi_clip: 1,
      is_arrangement_clip: 0,
      looping: 0,
      length: 8,
      start_marker: 0,
      loop_start: 0,
      loop_end: 8,
      signature_numerator: 4,
      signature_denominator: 4,
      ...properties,
    },
  });

  return LiveAPI.from(CLIP_PATH);
}

/**
 * A looping clip: a 4-beat loop from beat 4, after 4 beats of pre-roll.
 * @param properties - Overrides
 * @returns A handle on the clip
 */
function loopedWithPreRoll(properties: Record<string, unknown> = {}): LiveAPI {
  return sessionClip({
    looping: 1,
    length: 4,
    loop_start: 4,
    loop_end: 8,
    ...properties,
  });
}

describe("sourceStartOffset", () => {
  it("measures from the clip's start", () => {
    expect(sourceStartOffset(sessionClip(), "2|1")).toBe(4);
    expect(sourceStartOffset(sessionClip({ start_marker: 2 }), "2|1")).toBe(2);
  });

  it("is 0 at the clip's own start", () => {
    expect(sourceStartOffset(sessionClip({ start_marker: 4 }), "2|1")).toBe(0);
  });

  it("reads the position in the clip's meter", () => {
    const clip = sessionClip({
      signature_numerator: 3,
      signature_denominator: 4,
    });

    expect(sourceStartOffset(clip, "2|1")).toBe(3);
  });

  it("reads a clip that reports no meter in 4/4", () => {
    const clip = sessionClip({
      signature_numerator: null,
      signature_denominator: null,
    });

    expect(sourceStartOffset(clip, "2|1")).toBe(4);
  });

  it("refuses a position before the clip's start", () => {
    expect(() =>
      sourceStartOffset(sessionClip({ start_marker: 4 }), "1|3"),
    ).toThrow("sourceStart 1|3 is before the clip's start (2|1)");
  });

  it("refuses a position at or past an unlooped clip's end", () => {
    expect(() => sourceStartOffset(sessionClip(), "3|1")).toThrow(
      "sourceStart 3|1 is at or past the clip's end",
    );
  });

  it("reaches a position before the start marker after the first pass", () => {
    // Plays 2..4, then 0..4: beat 1 comes 3 beats in.
    const clip = sessionClip({
      looping: 1,
      length: 4,
      loop_end: 4,
      start_marker: 2,
    });

    expect(sourceStartOffset(clip, "1|2")).toBe(3);
  });

  it("refuses a position before both the start marker and the loop", () => {
    expect(() =>
      sourceStartOffset(loopedWithPreRoll({ start_marker: 2 }), "1|1"),
    ).toThrow("is before the clip's start");
  });

  it("wraps a position past the loop end back into the loop", () => {
    // 8 beats of copy: pre-roll 0..4, loop 4..8. Beat 9 is the loop's beat 5.
    expect(sourceStartOffset(loopedWithPreRoll(), "3|2")).toBe(5);
    expect(sourceStartOffset(loopedWithPreRoll(), "3|1")).toBe(4);
    expect(sourceStartOffset(loopedWithPreRoll(), "5|2")).toBe(5);
  });

  it("refuses a position past an arrangement clip shorter than its loop", () => {
    registerMockObject("arr", {
      path: livePath.track(0).arrangementClip(0),
      properties: {
        is_midi_clip: 1,
        is_arrangement_clip: 1,
        looping: 1,
        start_time: 16,
        end_time: 18,
        start_marker: 0,
        loop_start: 0,
        loop_end: 8,
      },
    });

    expect(() =>
      sourceStartOffset(
        LiveAPI.from(livePath.track(0).arrangementClip(0)),
        "1|4",
      ),
    ).toThrow("is at or past the clip's end");
  });

  it("leaves a clip with an empty loop unwrapped", () => {
    const clip = sessionClip({ looping: 1, length: 0, loop_end: 0 });

    expect(() => sourceStartOffset(clip, "2|1")).toThrow(
      "is at or past the clip's end",
    );
  });

  it("measures an unwarped audio clip at the song tempo", () => {
    registerMockObject("live_set", {
      path: livePath.liveSet,
      properties: { tempo: 120 },
    });

    // Markers are seconds: 1s in at 120bpm is beat 2.
    const clip = sessionClip({
      is_midi_clip: 0,
      is_audio_clip: 1,
      warping: 0,
      start_marker: 1,
      end_marker: 6,
      sample_length: 6 * 48000,
      sample_rate: 48000,
    });

    expect(sourceStartOffset(clip, "2|1")).toBe(2);
  });
});

describe("rangeCopyLengthBeats", () => {
  it("is the whole copy without a sourceStart", () => {
    expect(rangeCopyLengthBeats(loopedWithPreRoll(), undefined)).toBe(8);
  });

  it("is what's left of the clip after sourceStart", () => {
    expect(rangeCopyLengthBeats(sessionClip(), "1|3")).toBe(6);
    expect(copySpanBeats(sessionClip(), undefined, 4, 4, false, "1|3")).toBe(6);
  });

  it("is unknown to the planner when the clip never plays the position", () => {
    expect(
      copySpanBeats(sessionClip(), undefined, 4, 4, false, "9|1"),
    ).toBeNaN();
  });
});

describe("refuseUnreadableSourceStart", () => {
  it("takes a bar|beat position", () => {
    expect(() => refuseUnreadableSourceStart("3|1")).not.toThrow();
    expect(() => refuseUnreadableSourceStart("3|2.5")).not.toThrow();
  });

  it("refuses anything else", () => {
    expect(() => refuseUnreadableSourceStart("2bar")).toThrow(
      'sourceStart: Invalid bar|beat format: "2bar"',
    );
    expect(() => refuseUnreadableSourceStart("1|0")).toThrow(
      "sourceStart: beats are 1-indexed",
    );
  });
});
