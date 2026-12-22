// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearMockRegistry } from "#src/test/mocks/mock-registry.ts";
import { readOneClip } from "#src/tools/clip/read/read-clip.ts";
import {
  createClipProps44,
  createTestNote,
  setupMidiClipMock,
} from "../read-clip-test-helpers.ts";

describe("readOneClip with notes that don't play", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearMockRegistry();
  });

  // One note on the downbeat of each of 8 bars.
  const EIGHT_BARS = [60, 62, 64, 65, 67, 69, 71, 72].map((pitch, bar) =>
    createTestNote({ pitch, startTime: bar * 4 }),
  );

  /**
   * Read the notes of an 8-bar clip.
   * @param clipProps - The clip's properties, over an 8-bar region
   * @returns The read result
   */
  function readEightBars(clipProps: Record<string, number>) {
    setupMidiClipMock({
      trackIndex: 0,
      sceneIndex: 0,
      notes: EIGHT_BARS,
      clipProps: createClipProps44({
        length: 32,
        end_marker: 32,
        loop_end: 32,
        looping: 0,
        ...clipProps,
      }),
    });

    return readOneClip({ trackIndex: 0, sceneIndex: 0, include: ["notes"] });
  }

  it("says nothing when every note plays", () => {
    const result = readEightBars({});

    expect(result).not.toHaveProperty("unplayedNotes");
    expect(result).not.toHaveProperty("plays");
  });

  it("counts the notes outside the markers and says what plays", () => {
    const result = readEightBars({ start_marker: 8, end_marker: 24 });

    expect(result.unplayedNotes).toBe(4);
    expect(result.plays).toBe("3|1-7|1");
    expect(result.notes).toContain("C4 8|1");
  });

  it("stops a trimmed arrangement clip's span where the clip ends", () => {
    const result = readEightBars({
      is_arrangement_clip: 1,
      start_time: 100,
      end_time: 108,
      start_marker: 8,
    });

    expect(result.unplayedNotes).toBe(6);
    expect(result.plays).toBe("3|1-5|1");
  });

  it("lists both spans of a looping arrangement clip that ends mid-loop", () => {
    const result = readEightBars({
      is_arrangement_clip: 1,
      start_time: 100,
      end_time: 112,
      looping: 1,
      start_marker: 24,
    });

    expect(result.unplayedNotes).toBe(5);
    expect(result.plays).toBe("1|1-2|1,7|1-9|1");
  });

  it("leaves muted notes out of the count", () => {
    setupMidiClipMock({
      trackIndex: 0,
      sceneIndex: 0,
      notes: [
        createTestNote({ pitch: 60, startTime: 0 }),
        { ...createTestNote({ pitch: 64, startTime: 6 }), mute: 1 },
      ] as ReturnType<typeof createTestNote>[],
      clipProps: createClipProps44({ looping: 0 }),
    });

    const result = readOneClip({
      trackIndex: 0,
      sceneIndex: 0,
      include: ["notes"],
    });

    expect(result.mutedNotes).toBe(1);
    expect(result).not.toHaveProperty("unplayedNotes");
  });
});
