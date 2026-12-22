// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import { resizesLikeLiveClip } from "#src/test/mocks/registry/mock-clip-resize.ts";
import {
  recreatedClipLosses,
  recreateClip,
  recreateClipInSlot,
} from "../../recreate-clip.ts";

const LANE_PATH = livePath.track(0).takeLane(0);
const COPY_PATH = LANE_PATH.arrangementClip(0);
const SOURCE_PATH = livePath.track(0).arrangementClip(0);

/** A 4-bar unwarped, unlooped audio clip; markers count seconds (2 beats each). */
const AUDIO_SOURCE = {
  color: 16711680,
  file_path: "/samples/loop.wav",
  is_audio_clip: 1,
  is_midi_clip: 0,
  is_arrangement_clip: 1,
  start_time: 16,
  end_time: 32,
  length: 16,
  warping: 0,
  looping: 0,
  start_marker: 0,
  loop_start: 0,
  loop_end: 8,
  end_marker: 8,
  signature_numerator: 4,
  signature_denominator: 4,
};

/**
 * Register an audio source and a take lane whose create lands a copy.
 * @param copyProps - The copy's properties
 * @returns The copy
 */
function registerWorld(
  copyProps: Record<string, unknown> = {},
): ReturnType<typeof registerMockObject> {
  registerMockObject("live-set", {
    path: livePath.liveSet,
    type: "Song",
    properties: { tempo: 120 },
  });
  registerMockObject("src", {
    path: SOURCE_PATH,
    type: "Clip",
    properties: AUDIO_SOURCE,
  });

  const copy = registerMockObject("copy", {
    path: COPY_PATH,
    type: "Clip",
    properties: {
      is_arrangement_clip: 1,
      is_audio_clip: 1,
      has_groove: 1,
      start_time: 40,
      end_time: 56,
      warping: 0,
      looping: 0,
      start_marker: 0,
      loop_start: 0,
      loop_end: 8,
      end_marker: 8,
      ...copyProps,
    },
  });

  registerMockObject("lane", {
    path: LANE_PATH,
    type: "TakeLane",
    methods: { create_audio_clip: () => ["id", "copy"] },
  });

  return copy;
}

/**
 * Re-create the source onto the lane at beat 40.
 * @param losses - Collects what the copy lost
 */
function recreate(losses: string[] = []): void {
  recreateClip(
    LiveAPI.from(SOURCE_PATH),
    LiveAPI.from(LANE_PATH),
    40,
    undefined,
    undefined,
    losses,
    {},
  );
}

/**
 * How many times the copy's loop end was written.
 * @param copy - The copy
 * @returns The count
 */
function loopEndWrites(copy: ReturnType<typeof registerMockObject>): number {
  return copy.set.mock.calls.filter(([prop]) => prop === "loop_end").length;
}

describe("recreateClip on an audio source", () => {
  it("copies the source's color when there is no override", () => {
    const copy = registerWorld();

    recreate();

    expect(copy.set).toHaveBeenCalledWith("color", 16711680);
  });

  it("reports the groove as lost when it doesn't land on the copy", () => {
    registerMockObject("src", {
      path: SOURCE_PATH,
      type: "Clip",
      properties: { ...AUDIO_SOURCE, has_groove: 1, groove: ["id", 42] },
    });
    registerMockObject("copy", {
      path: COPY_PATH,
      type: "Clip",
      properties: { is_arrangement_clip: 1, has_groove: 0 },
    });
    registerMockObject("lane", {
      path: LANE_PATH,
      type: "TakeLane",
      methods: { create_audio_clip: () => ["id", "copy"] },
    });
    const losses: string[] = [];

    recreate(losses);

    expect(losses).toContain("groove isn't copied");
  });

  it("leaves a copy that came out at the source's span alone", () => {
    const copy = registerWorld();

    recreate();

    expect(loopEndWrites(copy)).toBe(1);
  });

  it("resizes an unwarped, unlooped copy in beats, not seconds", () => {
    // The sample is 4 seconds (8 beats), so Live holds the copy's ends there
    // while the source's 8-second ends are written; resizing then fixes it.
    const copy = registerWorld({ end_time: 48, loop_end: 4, end_marker: 4 });

    resizesLikeLiveClip(copy);

    const base = copy.set.getMockImplementation();
    let written = false;

    copy.set.mockImplementation((property: string, value: unknown) => {
      const ends = property === "loop_end" || property === "end_marker";

      base?.(property, ends && !written ? Math.min(Number(value), 4) : value);
      written ||= property === "color";
    });

    recreate();

    expect(copy.properties.end_time).toBe(56);
  });
});

describe("recreateClipInSlot on an audio source", () => {
  it("copies an arrangement clip into a slot without resizing it", () => {
    registerMockObject("src", {
      path: SOURCE_PATH,
      type: "Clip",
      properties: AUDIO_SOURCE,
    });

    const slotPath = livePath.track(1).clipSlot(0);
    let copy: ReturnType<typeof registerMockObject> | undefined;

    registerMockObject("slot", {
      path: slotPath,
      type: "ClipSlot",
      methods: {
        create_audio_clip: () => {
          copy = registerMockObject("slot_clip", {
            path: slotPath.clip(),
            type: "Clip",
            properties: { is_audio_clip: 1, start_time: 0, end_time: 8 },
          });

          return null;
        },
      },
    });
    const losses: string[] = [];

    const result = recreateClipInSlot(
      LiveAPI.from(SOURCE_PATH),
      LiveAPI.from(slotPath),
      undefined,
      undefined,
      losses,
    );

    expect(result.id).toBe("slot_clip");
    expect(losses).toStrictEqual([]);
    expect(loopEndWrites(copy as NonNullable<typeof copy>)).toBe(1);
  });
});

describe("recreatedClipLosses", () => {
  it("says an audio clip's warp markers reset", () => {
    registerMockObject("src", {
      path: SOURCE_PATH,
      type: "Clip",
      properties: { is_midi_clip: 0, warping: 1 },
    });

    expect(recreatedClipLosses(LiveAPI.from(SOURCE_PATH))).toStrictEqual([
      "warp markers reset to the sample's defaults",
    ]);
  });

  it("says nothing about warp markers for a MIDI clip", () => {
    registerMockObject("src", {
      path: SOURCE_PATH,
      type: "Clip",
      properties: { is_midi_clip: 1, warping: 1 },
    });

    expect(recreatedClipLosses(LiveAPI.from(SOURCE_PATH))).toStrictEqual([]);
  });
});
