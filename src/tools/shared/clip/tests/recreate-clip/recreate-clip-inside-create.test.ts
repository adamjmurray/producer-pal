// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Live 12.3 crashes when a new clip lands strictly inside another, so a
// re-create onto a main lane cuts the clip in the way first, unless the copy
// reaches that clip's end (which only trims it).

import { beforeEach, describe, expect, it, vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import { cutArrangementClipAt } from "#src/tools/shared/arrangement/arrangement-duplicate-workaround.ts";
import { type LaneView } from "#src/tools/shared/arrangement/helpers/arrangement-lane-view.ts";
import { registerLiveVersion } from "#src/tools/shared/schema/scale/tests/scale-test-helpers.ts";
import { recreateClip } from "../../recreate-clip.ts";

vi.mock(
  import("#src/tools/shared/arrangement/arrangement-duplicate-workaround.ts"),
  () => ({ cutArrangementClipAt: vi.fn() }),
);

const SOURCE_PATH = livePath.track(0).arrangementClip(0);
const TRACK_PATH = livePath.track(1);
// Bar 1 to bar 5 on the destination's main lane.
const HOST = { id: "50", start: 0, end: 16 };

/**
 * Register a source, and a main-lane destination that makes a clip on create.
 * @param source - The source clip's type-specific properties
 * @param createMethod - The track call that creates the copy
 */
function registerWorld(
  source: Record<string, unknown>,
  createMethod: string,
): void {
  registerMockObject("live-set", {
    path: livePath.liveSet,
    properties: { signature_numerator: 4, signature_denominator: 4 },
  });
  registerMockObject("src", {
    path: SOURCE_PATH,
    type: "Clip",
    properties: {
      is_arrangement_clip: 1,
      start_time: 0,
      end_time: 8,
      length: 8,
      start_marker: 0,
      end_marker: 8,
      loop_start: 0,
      loop_end: 8,
      looping: 0,
      signature_numerator: 4,
      signature_denominator: 4,
      ...source,
    },
    methods: { get_notes_extended: () => JSON.stringify({ notes: [] }) },
  });
  registerMockObject("copy", {
    path: TRACK_PATH.arrangementClip(0),
    type: "Clip",
    properties: { is_arrangement_clip: 1, start_time: 0, end_time: 8 },
  });
  registerMockObject("track", {
    path: TRACK_PATH,
    type: "Track",
    methods: { [createMethod]: () => ["id", "copy"] },
  });
}

/**
 * Re-create the source on t1's main lane, over a clip that spans bars 1 to 4.
 * @param startBeats - Where the copy starts
 */
function recreateAt(startBeats: number): void {
  const lanes = {
    covering: () => HOST,
  } as unknown as LaneView;

  try {
    recreateClip(
      LiveAPI.from(SOURCE_PATH),
      LiveAPI.from(TRACK_PATH),
      startBeats,
      undefined,
      undefined,
      [],
      { silenceWavPath: "/tmp/silence.wav", lanes },
    );
  } catch {
    // The mock's new clip may not resolve; only the cut matters here.
  }
}

describe("recreateClip over a main-lane clip on Live 12.3", () => {
  beforeEach(() => {
    vi.mocked(cutArrangementClipAt).mockReset();
    registerLiveVersion("12.3.8");
  });

  it("cuts a MIDI copy that ends inside the clip in the way", () => {
    registerWorld({ is_midi_clip: 1 }, "create_midi_clip");
    recreateAt(4);

    expect(cutArrangementClipAt).toHaveBeenCalledWith(
      expect.anything(),
      HOST,
      4,
      true,
      expect.anything(),
    );
  });

  it("doesn't cut a MIDI copy that runs to the end of the clip in the way", () => {
    registerWorld({ is_midi_clip: 1 }, "create_midi_clip");
    recreateAt(8);

    expect(cutArrangementClipAt).not.toHaveBeenCalled();
  });

  it("cuts for an audio copy as an audio clip", () => {
    registerWorld(
      { is_midi_clip: 0, is_audio_clip: 1, file_path: "/samples/loop.wav" },
      "create_audio_clip",
    );
    recreateAt(4);

    expect(cutArrangementClipAt).toHaveBeenCalledWith(
      expect.anything(),
      HOST,
      4,
      false,
      expect.anything(),
    );
  });
});
