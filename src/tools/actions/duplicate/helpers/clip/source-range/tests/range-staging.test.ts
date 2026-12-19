// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import { createShortenedClipInHolding } from "#src/tools/shared/arrangement/arrangement-holding-clip.ts";
import {
  createAndDeleteTempClip,
  removeTempArrangementClip,
} from "#src/tools/shared/arrangement/helpers/scratch-clips.ts";
import { moveClipFromHolding } from "#src/tools/shared/arrangement/arrangement-duplicate-workaround.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  stageAndPlace,
  stageInHolding,
  withScratchReporter,
} from "../range-staging.ts";

vi.mock(
  import("#src/tools/shared/arrangement/arrangement-holding-clip.ts"),
  () => ({
    createShortenedClipInHolding: vi.fn(() => ({
      holdingClipId: "holding_clip",
      holdingClip: null as unknown as LiveAPI,
    })),
  }),
);
vi.mock(
  import("#src/tools/shared/arrangement/helpers/scratch-clips.ts"),
  async (importOriginal) => ({
    ...(await importOriginal()),
    createAndDeleteTempClip: vi.fn(),
    removeTempArrangementClip: vi.fn(),
  }),
);

vi.mock(
  import("#src/tools/shared/arrangement/arrangement-duplicate-workaround.ts"),
  async (importOriginal) => ({
    ...(await importOriginal()),
    moveClipFromHolding: vi.fn(),
  }),
);

/**
 * @param isMidi - Whether the clip is MIDI
 * @returns An 8-bar arrangement clip
 */
function eightBars(isMidi: boolean): LiveAPI {
  registerMockObject("source", {
    path: livePath.track(0).arrangementClip(0),
    type: "Clip",
    properties: {
      is_arrangement_clip: 1,
      is_midi_clip: isMidi ? 1 : 0,
      start_time: 0,
      end_time: 32,
    },
  });

  return LiveAPI.from("source");
}

/**
 * @param past - The beat the holding copy must stay past
 * @returns What staging a range of bars 3-4 needs
 */
function edges(past: number, report?: (message: string) => void) {
  registerMockObject("track", { path: livePath.track(0) });

  return {
    track: LiveAPI.from(livePath.track(0)),
    startBeats: 16,
    offsetBeats: 8,
    past,
    report,
    context: { silenceWavPath: "/s.wav" },
  };
}

describe("stageInHolding", () => {
  it("cuts an audio clip without reading notes", () => {
    const staged = stageInHolding(eightBars(false), 8, edges(0));

    expect(staged).toStrictEqual({
      holdingClipId: "holding_clip",
      keptBeats: 8,
      crossed: [],
    });
  });

  it("stages past the beat it is given, which the track's lanes may not know", () => {
    stageInHolding(eightBars(true), 8, edges(500));

    // 100 beats of room past the stand-in's end.
    expect(createShortenedClipInHolding).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      16,
      600,
      true,
      expect.anything(),
    );
  });

  it("removes the holding copy when the front trim fails", () => {
    vi.mocked(createAndDeleteTempClip).mockImplementationOnce(() => {
      throw new Error("no temp clip");
    });

    expect(() => stageInHolding(eightBars(true), 8, edges(0))).toThrow(
      "no temp clip",
    );
    expect(removeTempArrangementClip).toHaveBeenCalledWith(
      expect.anything(),
      "holding_clip",
      undefined,
    );
  });

  it("refuses a clip that ends before the range starts", () => {
    // Live shortened a re-created stand-in to 4 beats; the range starts at 8.
    registerMockObject("short", {
      path: livePath.track(0).arrangementClip(1),
      type: "Clip",
      properties: {
        is_arrangement_clip: 1,
        is_midi_clip: 0,
        start_time: 100,
        end_time: 104,
      },
    });

    expect(() => stageInHolding(LiveAPI.from("short"), 8, edges(0))).toThrow(
      "shorter than the range's start",
    );
    expect(createShortenedClipInHolding).not.toHaveBeenCalled();
  });

  it("hands the copy's reporter to what makes scratch clips", () => {
    const report = vi.fn();

    stageInHolding(eightBars(true), 8, edges(0, report));

    expect(createShortenedClipInHolding).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      16,
      expect.any(Number),
      true,
      expect.objectContaining({ reportScratch: report }),
    );
    expect(createAndDeleteTempClip).toHaveBeenCalledWith(
      expect.anything(),
      expect.any(Number),
      8,
      true,
      expect.objectContaining({ reportScratch: report }),
    );
  });
});

describe("withScratchReporter", () => {
  it("leaves a context alone when there is no reporter to add", () => {
    const context: { reportScratch?: (message: string) => void } = {};

    expect(withScratchReporter(context)).toBe(context);
  });
});

describe("stageAndPlace", () => {
  /**
   * Put a clip on track 0's main lane.
   * @param start - Where it starts
   * @param end - Where it ends
   */
  function clipOnTrack(start: number, end: number): void {
    registerMockObject("on_track", {
      path: livePath.track(0).arrangementClip(3),
      type: "Clip",
      properties: { is_arrangement_clip: 1, start_time: start, end_time: end },
    });
    registerMockObject("live_set/tracks/0", {
      path: livePath.track(0),
      properties: { arrangement_clips: children("on_track") },
    });
  }

  it("lands a clip a failed move did place, and says so", () => {
    registerMockObject("live_set/tracks/0", {
      path: livePath.track(0),
      properties: { arrangement_clips: children() },
    });
    vi.mocked(moveClipFromHolding).mockImplementation(() => {
      clipOnTrack(16, 24);

      throw new Error("couldn't delete the holding copy");
    });

    const report = vi.fn();
    const result = stageAndPlace(eightBars(true), 8, edges(0, report));

    expect(result.placed.id).toBe("on_track");
    expect(result.problem).toBe(
      "Live reported an error placing it (couldn't delete the holding copy)",
    );
    // The holding copy is still tried again.
    expect(removeTempArrangementClip).toHaveBeenCalledWith(
      expect.anything(),
      "holding_clip",
      report,
    );
  });

  it("throws when the failed move placed nothing", () => {
    clipOnTrack(40, 48);
    vi.mocked(moveClipFromHolding).mockImplementation(() => {
      throw new Error("Live made no clip");
    });

    expect(() => stageAndPlace(eightBars(true), 8, edges(0))).toThrow(
      "Live made no clip",
    );
    expect(removeTempArrangementClip).toHaveBeenCalledOnce();
  });

  it("doesn't take a clip that was already there for its own", () => {
    clipOnTrack(16, 24);
    vi.mocked(moveClipFromHolding).mockImplementation(() => {
      throw new Error("Live made no clip");
    });

    expect(() => stageAndPlace(eightBars(true), 8, edges(0))).toThrow(
      "Live made no clip",
    );
  });

  it("doesn't take a clip of another length at the start for its own", () => {
    clipOnTrack(16, 40);
    vi.mocked(moveClipFromHolding).mockImplementation(() => {
      throw new Error("Live made no clip");
    });

    expect(() => stageAndPlace(eightBars(true), 8, edges(0))).toThrow(
      "Live made no clip",
    );
  });
});
