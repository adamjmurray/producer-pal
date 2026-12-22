// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SAME_TIME_EPSILON } from "#src/shared/config.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import * as scratchClips from "#src/tools/shared/arrangement/helpers/scratch-clips.ts";
import { handleUnloopedLengthening } from "./unlooped-lengthening.ts";
import {
  clipLandedNothing,
  newClipReasons,
  type ClipReasons,
} from "#src/tools/clip/update/helpers/entries/clip-reasons.ts";
import { joinedClipReason } from "#src/tools/clip/update/helpers/update-clip-test-helpers.ts";

const NO_MORE_CONTENT = "the audio file has no more content to show";
const NO_AUDIO_SHOWN =
  "arrangementLength unchanged: the clip shows no audio to lengthen";

/** What the last run's clip said on its entry. */
let reasons: ClipReasons = newClipReasons();
const clipReason = (): string => joinedClipReason(reasons, "clip-1");

interface RunOpts {
  props: Record<string, unknown>;
  isAudioClip: boolean;
  arrangementLengthBeats: number;
  currentArrangementLength: number;
  currentEndTime?: number;
  clipStartMarker: number;
  fileContentBoundary?: number;
  /** Plays Live's side of a `set`, given the props before the write. */
  onSet?: (
    props: Record<string, unknown>,
    property: string,
    value: number,
  ) => void;
}

/**
 * Invoke handleUnloopedLengthening with a mock clip and a spied
 * createAudioClipInSession (used by the warped-audio path).
 * @param opts - Test inputs (clip props, dispatch flags, boundary values)
 * @returns The result array, the clip.set spy, and the session-creation spy
 */
function run(opts: RunOpts) {
  reasons = newClipReasons();

  const props: Record<string, unknown> = {
    start_marker: opts.clipStartMarker,
    ...opts.props,
  };
  const set = vi.fn((property: string, value: number) =>
    opts.onSet?.(props, property, value),
  );
  const clip = {
    id: "clip-1",
    getProperty: vi.fn((p: string) => props[p]),
    set,
  } as unknown as LiveAPI;
  const clearAhead = vi.fn();

  const spy = vi
    .spyOn(scratchClips, "createAudioClipInSession")
    .mockReturnValue({
      clip: {
        getProperty: vi.fn((p: string) =>
          p === "end_marker" ? opts.fileContentBoundary : undefined,
        ),
      } as unknown as LiveAPI,
      slot: { call: vi.fn() } as unknown as LiveAPI,
    });

  const result = handleUnloopedLengthening({
    clip,
    isAudioClip: opts.isAudioClip,
    arrangementLengthBeats: opts.arrangementLengthBeats,
    currentArrangementLength: opts.currentArrangementLength,
    currentEndTime: opts.currentEndTime ?? 0,
    track: {} as unknown as LiveAPI,
    clearAhead,
    reasons,
  });

  return { result, set, spy, clearAhead };
}

/**
 * Set the Live Set's tempo, which converts an unwarped clip's seconds to beats.
 * @param tempo - BPM
 */
function setTempo(tempo: number): void {
  registerMockObject("live-set", {
    path: livePath.liveSet,
    type: "Song",
    properties: { tempo },
  });
}

const AUDIO_PROPS = { warping: 0, end_marker: 10, loop_start: 2, loop_end: 10 };

interface UnwarpedOpts {
  end_time: number;
  currentEndTime?: number;
  currentArrangementLength?: number;
  arrangementLengthBeats?: number;
}

/**
 * Run the unwarped-audio path with shared clip props (content length 10).
 * @param o - Per-test overrides for end_time and length parameters
 * @returns Same shape as run()
 */
function unwarped(o: UnwarpedOpts) {
  return run({
    props: { ...AUDIO_PROPS, end_time: o.end_time },
    isAudioClip: true,
    clipStartMarker: 0,
    currentEndTime: o.currentEndTime ?? 8,
    currentArrangementLength: o.currentArrangementLength ?? 8,
    arrangementLengthBeats: o.arrangementLengthBeats ?? 16,
  });
}

interface WarpedOpts {
  end_marker: number;
  clipStartMarker: number;
  fileContentBoundary: number;
  currentArrangementLength: number;
  arrangementLengthBeats: number;
  currentEndTime?: number;
  /** The clip's own warp markers and file, when the test gives it any. */
  markerProps?: Record<string, unknown>;
}

/**
 * Run the warped-audio path (warping=1, session boundary via spy).
 * @param o - Per-test overrides for markers, boundary, and length parameters
 * @returns Same shape as run()
 */
function warped(o: WarpedOpts) {
  return run({
    props: {
      warping: 1,
      end_marker: o.end_marker,
      loop_start: 0,
      file_path: "x.wav",
      ...o.markerProps,
    },
    isAudioClip: true,
    clipStartMarker: o.clipStartMarker,
    currentArrangementLength: o.currentArrangementLength,
    arrangementLengthBeats: o.arrangementLengthBeats,
    fileContentBoundary: o.fileContentBoundary,
    ...(o.currentEndTime != null && { currentEndTime: o.currentEndTime }),
  });
}

describe("handleUnloopedLengthening", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // 1 beat a second.
    setTempo(60);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("MIDI clip", () => {
    it("does not extend end_marker when targetEndMarker equals currentEndMarker", () => {
      // clipStartMarker(0) + arrangementLengthBeats(8) == currentEndMarker(8)
      const { result, set } = run({
        props: { end_marker: 8, loop_start: 0 },
        isAudioClip: false,
        arrangementLengthBeats: 8,
        currentArrangementLength: 0,
        clipStartMarker: 0,
      });

      expect(set).not.toHaveBeenCalledWith("end_marker", expect.anything());
      expect(set).toHaveBeenCalledWith("loop_end", 8); // loop_start(0) + 8
      expect(result).toStrictEqual([{ id: "clip-1" }]);
    });

    it("extends end_marker and loop_end when target exceeds current", () => {
      // targetEndMarker = 0 + 8 = 8 > currentEndMarker(4)
      const { result, set } = run({
        props: { end_marker: 4, loop_start: 2 },
        isAudioClip: false,
        arrangementLengthBeats: 8,
        currentArrangementLength: 0,
        clipStartMarker: 0,
      });

      expect(set).toHaveBeenCalledWith("end_marker", 8);
      expect(set).toHaveBeenCalledWith("loop_end", 10); // loop_start(2) + 8
      expect(result).toStrictEqual([{ id: "clip-1" }]);
    });
  });

  describe("MIDI clip read-back", () => {
    it("says where it landed when Live stopped it short", () => {
      run({
        props: { end_marker: 4, loop_start: 0, end_time: 20 },
        isAudioClip: false,
        arrangementLengthBeats: 16,
        currentArrangementLength: 4,
        currentEndTime: 12,
        clipStartMarker: 0,
      });

      expect(clipReason()).toBe(
        "arrangementLength landed at 3bar: Live stopped the clip there",
      );
    });

    it("says where it landed when it grew past the target", () => {
      // Starts at 8; asked for 16 beats (ends at 24), ends at 28.
      run({
        props: { end_marker: 4, loop_start: 0, end_time: 28 },
        isAudioClip: false,
        arrangementLengthBeats: 16,
        currentArrangementLength: 4,
        currentEndTime: 12,
        clipStartMarker: 0,
      });

      expect(clipReason()).toBe(
        "arrangementLength landed at 5bar: Live stopped the clip there",
      );
    });

    it("reports no resize when the clip didn't grow at all", () => {
      const { result } = run({
        props: { end_marker: 4, loop_start: 0, end_time: 12 },
        isAudioClip: false,
        arrangementLengthBeats: 16,
        currentArrangementLength: 4,
        currentEndTime: 12,
        clipStartMarker: 0,
      });

      expect(result).toStrictEqual([]);
      expect(clipReason()).toBe(
        "arrangementLength unchanged: Live stopped the clip there",
      );
      expect(reasons.refused.has("clip-1")).toBe(true);
      expect(reasons.landed.has("clip-1")).toBe(false);
    });

    it("says nothing when it reached the full length", () => {
      run({
        props: { end_marker: 4, loop_start: 0, end_time: 24 },
        isAudioClip: false,
        arrangementLengthBeats: 16,
        currentArrangementLength: 4,
        currentEndTime: 12,
        clipStartMarker: 0,
      });

      expect(clipReason()).toBe("");
    });
  });

  describe("MIDI clip read-back at the rounding boundary", () => {
    // Start 0, so the landed span reads back as end_time exactly.
    const midi = (end_time: number) =>
      run({
        props: { end_marker: 4, loop_start: 0, end_time },
        isAudioClip: false,
        arrangementLengthBeats: 16,
        currentArrangementLength: 8,
        currentEndTime: 8,
        clipStartMarker: 0,
      });

    it("reports no resize when it grew by exactly the rounding", () => {
      const { result } = midi(8 + SAME_TIME_EPSILON);

      expect(result).toStrictEqual([]);
      expect(reasons.refused.has("clip-1")).toBe(true);
    });

    it("says nothing when it fell short of the full length by exactly the rounding", () => {
      const { result } = midi(16 - SAME_TIME_EPSILON);

      expect(result).toStrictEqual([{ id: "clip-1" }]);
      expect(clipReason()).toBe("");
    });
  });

  describe("audio clip content-length gate", () => {
    it("refuses without lengthening when content length is zero", () => {
      // contentLength = end_marker(4) - clipStartMarker(4) = 0 <= SAME_TIME_EPSILON
      const { result, set, spy } = run({
        props: { warping: 1, end_marker: 4, loop_start: 0, file_path: "x.wav" },
        isAudioClip: true,
        arrangementLengthBeats: 16,
        currentArrangementLength: 8,
        clipStartMarker: 4,
        fileContentBoundary: 99,
      });

      expect(spy).not.toHaveBeenCalled();
      expect(set).not.toHaveBeenCalledWith("loop_end", expect.anything());
      expect(result).toStrictEqual([]);
      expect(clipReason()).toBe(NO_AUDIO_SHOWN);
    });

    it("refuses when content length exactly equals SAME_TIME_EPSILON", () => {
      // contentLength = SAME_TIME_EPSILON; `<= SAME_TIME_EPSILON` is true, `< SAME_TIME_EPSILON` would be false
      const { result, spy } = run({
        props: {
          warping: 1,
          end_marker: SAME_TIME_EPSILON,
          loop_start: 0,
          file_path: "x.wav",
        },
        isAudioClip: true,
        arrangementLengthBeats: 16,
        currentArrangementLength: 8,
        clipStartMarker: 0,
        fileContentBoundary: 99,
      });

      expect(spy).not.toHaveBeenCalled();
      expect(result).toStrictEqual([]);
      expect(clipReason()).toBe(NO_AUDIO_SHOWN);
    });
  });

  describe("warped unlooped audio", () => {
    it("caps loop_end at the file content boundary and says where it landed", () => {
      // totalContentFromStart = 20 - 4 = 16, capped below requested 100
      const { result, set } = warped({
        end_marker: 20,
        clipStartMarker: 4,
        fileContentBoundary: 20,
        currentArrangementLength: 8,
        arrangementLengthBeats: 100,
      });

      expect(set).toHaveBeenCalledWith("loop_end", 16); // loop_start(0) + 16
      expect(result).toStrictEqual([{ id: "clip-1" }]);
      expect(clipReason()).toBe(
        `arrangementLength landed at 4bar: ${NO_MORE_CONTENT}`,
      );
      // It grew, so the clip is a real entry rather than a skip.
      expect(clipLandedNothing(reasons, "clip-1")).toBe(false);
    });

    it("says nothing changed when no additional content is available", () => {
      // totalContentFromStart(8) == currentArrangementLength(8)
      const { result, set } = warped({
        end_marker: 12,
        clipStartMarker: 4,
        fileContentBoundary: 12,
        currentArrangementLength: 8,
        arrangementLengthBeats: 50,
      });

      expect(clipReason()).toBe(
        `arrangementLength unchanged: ${NO_MORE_CONTENT}`,
      );
      expect(set).not.toHaveBeenCalledWith("loop_end", expect.anything());
      // Nothing grew, so no clip counts as resized.
      expect(result).toStrictEqual([]);
    });

    it("skips at the exact no-content boundary (content == current + SAME_TIME_EPSILON)", () => {
      // totalContentFromStart == currentArrangementLength + SAME_TIME_EPSILON
      const { set } = warped({
        end_marker: 10,
        clipStartMarker: 0,
        fileContentBoundary: 8 + SAME_TIME_EPSILON,
        currentArrangementLength: 8,
        arrangementLengthBeats: 50,
      });

      expect(clipReason()).toBe(
        `arrangementLength unchanged: ${NO_MORE_CONTENT}`,
      );
      expect(set).not.toHaveBeenCalledWith("loop_end", expect.anything());
    });

    it("says nothing when the full requested length is achievable", () => {
      // effectiveTarget(16) == arrangementLengthBeats(16), no cap warning
      const { set } = warped({
        end_marker: 30,
        clipStartMarker: 0,
        fileContentBoundary: 30,
        currentArrangementLength: 8,
        arrangementLengthBeats: 16,
      });

      expect(set).toHaveBeenCalledWith("loop_end", 16);
      expect(clipReason()).toBe("");
    });

    it("says nothing at the exact cap boundary (target == requested - SAME_TIME_EPSILON)", () => {
      // effectiveTarget == arrangementLengthBeats - SAME_TIME_EPSILON; `<` is false there
      const { set } = warped({
        end_marker: 16,
        clipStartMarker: 0,
        fileContentBoundary: 16 - SAME_TIME_EPSILON,
        currentArrangementLength: 4,
        arrangementLengthBeats: 16,
      });

      expect(set).toHaveBeenCalledWith("loop_end", 16 - SAME_TIME_EPSILON);
      expect(clipReason()).toBe("");
    });

    it("does not extend end_marker when target equals current end_marker", () => {
      // targetEndMarker = clipStartMarker(4) + effectiveTarget(16) == currentEndMarker(20)
      const { set } = warped({
        end_marker: 20,
        clipStartMarker: 4,
        fileContentBoundary: 20,
        currentArrangementLength: 8,
        arrangementLengthBeats: 16,
      });

      expect(set).toHaveBeenCalledWith("loop_end", 16);
      expect(set).not.toHaveBeenCalledWith("end_marker", expect.anything());
    });
  });

  describe("warped unlooped audio with its own warp markers", () => {
    // A 4.8 s file the clip stretches over 16 beats. A fresh clip of the same
    // file would say 8, which is what the scratch clip reports here.
    const markerProps = {
      sample_length: 211680,
      sample_rate: 44100,
      warp_markers: JSON.stringify({
        warp_markers: [
          { sample_time: 0, beat_time: 0 },
          { sample_time: 4.8, beat_time: 16 },
          { sample_time: 4.81875, beat_time: 16.03125 },
        ],
      }),
    };

    it("measures the file end on the clip's markers, not a fresh clip's", () => {
      const { result, set, spy } = warped({
        end_marker: 5,
        clipStartMarker: 0,
        fileContentBoundary: 8,
        currentArrangementLength: 5,
        arrangementLengthBeats: 12,
        markerProps,
      });

      expect(set).toHaveBeenCalledWith("loop_end", 12);
      expect(result).toStrictEqual([{ id: "clip-1" }]);
      expect(clipReason()).toBe("");
      expect(spy).not.toHaveBeenCalled();
    });

    it("stops at the file end the clip's markers give", () => {
      const { set } = warped({
        end_marker: 5,
        clipStartMarker: 0,
        fileContentBoundary: 8,
        currentArrangementLength: 5,
        arrangementLengthBeats: 100,
        markerProps,
      });

      expect(set).toHaveBeenCalledWith("loop_end", 16);
      expect(clipReason()).toBe(
        `arrangementLength landed at 4bar: ${NO_MORE_CONTENT}`,
      );
    });
  });

  describe("unwarped unlooped audio", () => {
    it("sets loop_end from the Set's tempo", () => {
      // 60 BPM is 1 beat a second: 16 beats from loop_start(2) is 18 seconds.
      const { set } = unwarped({ end_time: 24 });

      expect(set).toHaveBeenCalledWith("loop_end", 18);
    });

    // A clip made before another clip spans 32 beats of a 36-beat sample: 20 s
    // at 108 BPM. Its markers still cover the whole sample.
    describe("a clip that spans less than its sample", () => {
      // Live gives loop_end 20 the 36 beats it is worth, unless it already has it.
      // `landsAt` makes it land at that span instead.
      const clipped = (
        arrangementLengthBeats = 36,
        liveIgnores = false,
        landsAt?: number,
      ) => {
        setTempo(108);

        return run({
          onSet: (props, property, value) => {
            if (
              !liveIgnores &&
              property === "loop_end" &&
              value !== props.loop_end
            ) {
              props.loop_end = value;
              props.end_time = landsAt ?? value * 1.8;
            }
          },
          props: {
            warping: 0,
            start_time: 0,
            end_time: 32,
            loop_start: 0,
            loop_end: 20,
            end_marker: 20,
            sample_length: 441000,
            sample_rate: 22050,
          },
          isAudioClip: true,
          clipStartMarker: 0,
          currentEndTime: 32,
          currentArrangementLength: 32,
          arrangementLengthBeats,
        });
      };

      it("converts seconds at the Set's tempo, not at its span over its markers", () => {
        // Span over markers would be 1.6 beats a second and ask for 22.5 s.
        const { set, clearAhead } = clipped(34);

        expect(set.mock.calls).toStrictEqual([
          ["loop_end", 34 / 1.8],
          ["end_marker", 34 / 1.8],
        ]);
        expect(clearAhead).toHaveBeenCalledWith(34);
      });

      it("rewrites a loop_end that is already the target, via half of it", () => {
        const { set, result } = clipped();

        expect(set.mock.calls).toStrictEqual([
          ["loop_end", 10],
          ["loop_end", 20],
          ["end_marker", 20],
        ]);
        expect(result).toStrictEqual([{ id: "clip-1" }]);
      });

      it("moves end_marker to where the clip landed, short of the target", () => {
        const { set } = clipped(36, false, 34);

        expect(set).toHaveBeenLastCalledWith("end_marker", 34 / 1.8);
      });

      it("says where the clip landed when it overshoots the target", () => {
        clipped(34, false, 36);

        expect(clipReason()).toBe(
          "arrangementLength landed at 9bar: Live stopped the clip there",
        );
      });

      it("says the file ran out when the clip lands short of a target past it", () => {
        // The file holds 36 beats; Live stops it there.
        clipped(48, false, 36);

        expect(clipReason()).toBe(
          `arrangementLength landed at 9bar: ${NO_MORE_CONTENT}`,
        );
      });

      it("blames Live, not the file, when the file reaches the target", () => {
        const { result } = clipped(36, true);

        expect(result).toStrictEqual([]);
        expect(clipReason()).toBe(
          "arrangementLength unchanged: Live stopped the clip there",
        );
      });
    });

    it.each([
      [12, 0.9],
      [-12, 3.6],
    ])(
      "converts seconds at the clip's transpose (%d semitones)",
      (pitch_coarse, beatsPerSecond) => {
        // 108 BPM is 1.8 beats a second before the transpose.
        setTempo(108);

        const { set, result } = run({
          onSet: (props, property, value) => {
            if (property === "loop_end") {
              props.end_time = value * beatsPerSecond;
            }
          },
          props: {
            warping: 0,
            pitch_coarse,
            pitch_fine: 0,
            start_time: 0,
            end_time: 4 * beatsPerSecond,
            loop_start: 0,
            loop_end: 4,
            end_marker: 4,
            sample_length: 441000,
            sample_rate: 22050,
          },
          isAudioClip: true,
          clipStartMarker: 0,
          currentEndTime: 4 * beatsPerSecond,
          currentArrangementLength: 4 * beatsPerSecond,
          arrangementLengthBeats: 8 * beatsPerSecond,
        });

        expect(set.mock.calls).toStrictEqual([
          ["loop_end", 8],
          ["end_marker", 8],
        ]);
        expect(result).toStrictEqual([{ id: "clip-1" }]);
        expect(clipReason()).toBe("");
      },
    );

    it("moves end_marker with the loop end when a shortened clip grows again", () => {
      // Shortened to 8 beats (4.4444 s), then asked for the whole 36.
      setTempo(108);

      const { set, result } = run({
        onSet: (props, property, value) => {
          if (property === "loop_end") {
            props.end_time = value * 1.8;
          }
        },
        props: {
          warping: 0,
          start_time: 0,
          end_time: 8,
          loop_start: 0,
          loop_end: 8 / 1.8,
          end_marker: 8 / 1.8,
          sample_length: 441000,
          sample_rate: 22050,
        },
        isAudioClip: true,
        clipStartMarker: 0,
        currentEndTime: 8,
        currentArrangementLength: 8,
        arrangementLengthBeats: 36,
      });

      expect(set.mock.calls).toStrictEqual([
        ["loop_end", 20],
        ["end_marker", 20],
      ]);
      expect(result).toStrictEqual([{ id: "clip-1" }]);
    });

    it("says nothing changed at the file boundary", () => {
      // actualArrangementLength == currentArrangementLength(8)
      const { result } = unwarped({ end_time: 8 });

      expect(clipReason()).toBe(
        `arrangementLength unchanged: ${NO_MORE_CONTENT}`,
      );
      expect(result).toStrictEqual([]);
    });

    it("says nothing changed at the exact boundary (actual == current + SAME_TIME_EPSILON)", () => {
      // actualArrangementLength == currentArrangementLength + SAME_TIME_EPSILON
      unwarped({ end_time: 8 + SAME_TIME_EPSILON });

      expect(clipReason()).toBe(
        `arrangementLength unchanged: ${NO_MORE_CONTENT}`,
      );
    });

    it("says where it landed when it falls short of the request", () => {
      // actual(12) is between current(8) and requested(16)
      const { result } = unwarped({ end_time: 12 });

      expect(result).toStrictEqual([{ id: "clip-1" }]);
      expect(clipReason()).toBe(
        `arrangementLength landed at 3bar: ${NO_MORE_CONTENT}`,
      );
    });

    it("says nothing when the requested length is fully achieved", () => {
      // actualArrangementLength(16) == requested(16)
      unwarped({ end_time: 16 });

      expect(clipReason()).toBe("");
    });

    it("says nothing at the exact cap boundary (actual == requested - SAME_TIME_EPSILON)", () => {
      // actualArrangementLength == arrangementLengthBeats - SAME_TIME_EPSILON; `<` is false
      unwarped({ end_time: 16 - SAME_TIME_EPSILON });

      expect(clipReason()).toBe("");
    });

    it("computes clip start time by subtracting current length from end time", () => {
      // clipStartTime = currentEndTime(12) - current(8) = 4; actual = 20 - 4 = 16 -> capped
      unwarped({
        end_time: 20,
        currentEndTime: 12,
        arrangementLengthBeats: 100,
      });

      expect(clipReason()).toBe(
        `arrangementLength landed at 4bar: ${NO_MORE_CONTENT}`,
      );
    });

    it("computes achieved length by subtracting start time from new end time", () => {
      // clipStartTime = 10 - 8 = 2; actual = 18 - 2 = 16 -> capped below requested 18
      unwarped({
        end_time: 18,
        currentEndTime: 10,
        arrangementLengthBeats: 18,
      });

      expect(clipReason()).toBe(
        `arrangementLength landed at 4bar: ${NO_MORE_CONTENT}`,
      );
    });
  });

  describe("clearing ahead", () => {
    it("clears a MIDI clip's whole target span before it grows", () => {
      const { clearAhead, set } = run({
        props: { end_marker: 4, loop_start: 0 },
        isAudioClip: false,
        arrangementLengthBeats: 16,
        currentArrangementLength: 4,
        currentEndTime: 12,
        clipStartMarker: 0,
      });

      expect(clearAhead).toHaveBeenCalledWith(24);
      expect(clearAhead.mock.invocationCallOrder[0]).toBeLessThan(
        set.mock.invocationCallOrder[0] ?? 0,
      );
    });

    it("clears warped audio only as far as its file reaches", () => {
      const { clearAhead } = warped({
        end_marker: 8,
        clipStartMarker: 0,
        fileContentBoundary: 12,
        currentArrangementLength: 8,
        arrangementLengthBeats: 16,
        currentEndTime: 8,
      });

      expect(clearAhead).toHaveBeenCalledWith(12);
    });

    it("clears unwarped audio only as far as its file reaches", () => {
      // 120 BPM is 2 beats a second; the file holds 6s past loop_start(2), so
      // 12 beats.
      setTempo(120);

      const { clearAhead } = run({
        props: {
          ...AUDIO_PROPS,
          loop_end: 6,
          sample_length: 8,
          sample_rate: 1,
          end_time: 12,
        },
        isAudioClip: true,
        clipStartMarker: 0,
        currentEndTime: 8,
        currentArrangementLength: 8,
        arrangementLengthBeats: 32,
      });

      expect(clearAhead).toHaveBeenCalledWith(12);
    });

    it("clears unwarped audio the whole target span when its file length is unknown", () => {
      const { clearAhead } = unwarped({ end_time: 16 });

      expect(clearAhead).toHaveBeenCalledWith(16);
    });

    it("clears nothing for audio that shows nothing", () => {
      const { clearAhead } = run({
        props: { warping: 1, end_marker: 0 },
        isAudioClip: true,
        clipStartMarker: 0,
        currentArrangementLength: 4,
        arrangementLengthBeats: 8,
      });

      expect(clearAhead).not.toHaveBeenCalled();
    });
  });
});
