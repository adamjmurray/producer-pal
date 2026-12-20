// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import { newClipReasons } from "../../entries/clip-reasons.ts";
import { noteRegionReadBack } from "../region-read-back.ts";

const METER = { timeSigNumerator: 4, timeSigDenominator: 4 };

describe("noteRegionReadBack", () => {
  it("asks Live nothing when the call asked for no region", () => {
    const getProperty = vi.fn();
    const clip = { id: "c", getProperty } as unknown as LiveAPI;
    const reasons = newClipReasons();

    noteRegionReadBack(
      clip,
      reasons,
      { startBeats: null, lengthBeats: null },
      METER,
      false,
    );

    expect(getProperty).not.toHaveBeenCalled();
  });

  describe("an arrangement clip's span", () => {
    /**
     * An unlooped arrangement MIDI clip at 1|1 whose region is 2 bars, in a
     * 3/4 song so the span's meter shows.
     * @param endTime - Where it ends on the timeline, in beats
     * @param spanBefore - Its span before the write; omit for a call that sets
     *   the span itself
     * @param isLooping - Whether it loops
     * @returns What the entry is told
     */
    function readBack(
      endTime: number,
      spanBefore?: number,
      isLooping = false,
    ): Record<string, number | string> | undefined {
      registerMockObject("live_set", {
        path: livePath.liveSet,
        properties: { signature_numerator: 3, signature_denominator: 4 },
      });
      registerMockObject("c", {
        path: livePath.track(0).arrangementClip(0),
        type: "Clip",
        properties: {
          is_audio_clip: 0,
          start_marker: 0,
          end_marker: 8,
          loop_start: 0,
          loop_end: 8,
          start_time: 0,
          end_time: endTime,
        },
      });

      const reasons = newClipReasons();

      noteRegionReadBack(
        LiveAPI.from("id c"),
        reasons,
        { startBeats: 0, lengthBeats: 8 },
        METER,
        isLooping,
        spanBefore,
      );

      return reasons.readBacks.get("c");
    }

    it("says how long the clip is now when the region grew it", () => {
      expect(readBack(8, 4)).toStrictEqual({ arrangementLength: "2bar+n/2" });
    });

    it("says so when the next clip kept it shorter than its region", () => {
      expect(readBack(4, 4)).toStrictEqual({ arrangementLength: "1bar+n/4" });
    });

    it("stays quiet when the clip spans its region as before", () => {
      expect(readBack(8, 8)).toBeUndefined();
    });

    it("stays quiet for a looping clip whose span held", () => {
      expect(readBack(4, 4, true)).toBeUndefined();
    });

    it("stays quiet when the call sets the span itself", () => {
      expect(readBack(4)).toBeUndefined();
    });
  });
});
