// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import { fakeArrangementClip } from "./helpers/fake-arrangement-clip.ts";
import { resizeArrangementClip } from "../arrangement-clip-resize.ts";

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

describe("resizeArrangementClip", () => {
  beforeEach(() => {
    // 2 beats a second, the fake clip's default.
    setTempo(120);
  });

  describe("a looped clip", () => {
    it.each([
      ["lengthens past one loop pass", 16],
      ["shortens below one loop pass", 2],
      ["lands on a fractional span", 9.25],
    ])("%s, keeping the loop", (_, span) => {
      const { clip, state } = fakeArrangementClip();

      expect(
        resizeArrangementClip({ clip, spanBeats: span, isAudioClip: false }),
      ).toBe(span);
      expect(state).toStrictEqual(
        expect.objectContaining({ looping: true, loopStart: 0, loopEnd: 4 }),
      );
    });

    it("counts the span from a start marker inside the loop", () => {
      const { clip, state } = fakeArrangementClip({
        startMarker: 2,
        endMarker: 12,
        unloopedEnd: 10,
        span: 10,
      });

      resizeArrangementClip({ clip, spanBeats: 6, isAudioClip: true });

      expect(state.span).toBe(6);
      expect(state.endMarker).toBe(8);
    });

    it("ignores Live's remembered unlooped end", () => {
      const { clip, state } = fakeArrangementClip({ unloopedEnd: 30 });

      resizeArrangementClip({ clip, spanBeats: 8, isAudioClip: false });

      expect(state.span).toBe(8);
    });

    it("reports landing short at the next clip", () => {
      const { clip } = fakeArrangementClip({ nextClipStart: 6 });

      expect(
        resizeArrangementClip({ clip, spanBeats: 16, isAudioClip: false }),
      ).toBe(6);
    });

    it("loops the clip again when setting the span throws", () => {
      const { clip, state, set } = fakeArrangementClip();
      const live = set.getMockImplementation() as (
        p: string,
        v: number,
      ) => void;

      set.mockImplementation((property: string, value: number) => {
        if (property === "end_marker") {
          throw new Error("refused");
        }

        live(property, value);
      });

      expect(() =>
        resizeArrangementClip({ clip, spanBeats: 8, isAudioClip: false }),
      ).toThrow("refused");
      expect(state).toStrictEqual(
        expect.objectContaining({ looping: true, loopStart: 0, loopEnd: 4 }),
      );
    });

    it("writes the loop brace back only when Live moved it", () => {
      const { clip, set } = fakeArrangementClip();

      resizeArrangementClip({ clip, spanBeats: 8, isAudioClip: false });

      expect(set.mock.calls.map(([property]) => property)).toStrictEqual([
        "looping",
        "loop_end",
        "end_marker",
        "looping",
      ]);
    });

    it.each([
      ["a brace that moved later", { loopStart: 6, loopEnd: 8 }],
      ["a brace that moved before it", { loopStart: 0, loopEnd: 1 }],
      ["a brace whose start alone moved", { loopStart: 0, loopEnd: 3 }],
      ["a brace whose end alone moved", { loopStart: 1, loopEnd: 8 }],
    ])("restores %s without crossing it", (_, moved) => {
      const { clip, state, set } = fakeArrangementClip({
        loopStart: 1,
        loopEnd: 3,
      });

      // Live restoring a different brace than the clip had.
      set.mockImplementationOnce(() => {
        state.looping = false;
      });
      set.mockImplementationOnce((_property: string, value: number) => {
        state.unloopedEnd = value;
        state.span = value;
      });
      set.mockImplementationOnce(() => undefined);
      set.mockImplementationOnce(() => {
        Object.assign(state, { looping: true, ...moved });
      });

      resizeArrangementClip({ clip, spanBeats: 8, isAudioClip: false });

      expect(state).toStrictEqual(
        expect.objectContaining({ loopStart: 1, loopEnd: 3 }),
      );
    });
  });

  describe("an unlooped clip", () => {
    it("moves loop_end and end_marker with the span", () => {
      const { clip, state } = fakeArrangementClip({
        looping: false,
        unloopedEnd: 9,
        endMarker: 9,
        span: 9,
      });

      resizeArrangementClip({ clip, spanBeats: 3, isAudioClip: false });

      expect(state).toStrictEqual(
        expect.objectContaining({ span: 3, unloopedEnd: 3, endMarker: 3 }),
      );
    });

    it("counts unwarped audio's markers in seconds", () => {
      const { clip, state } = fakeArrangementClip({
        looping: false,
        warping: false,
        unloopedEnd: 2,
        endMarker: 2,
        span: 4,
      });

      resizeArrangementClip({ clip, spanBeats: 2, isAudioClip: true });

      expect(state).toStrictEqual(
        expect.objectContaining({ span: 2, unloopedEnd: 1, endMarker: 1 }),
      );
    });

    it("counts unwarped audio's seconds from a loop start past 0", () => {
      // The clip plays from second 1 to 3 over 4 beats: 2 beats a second, so a
      // span of 2 beats is 1 second.
      const { clip, state } = fakeArrangementClip({
        looping: false,
        warping: false,
        startMarker: 1,
        unloopedEnd: 3,
        endMarker: 3,
        span: 4,
        beatsPerSecond: 2,
      });

      resizeArrangementClip({ clip, spanBeats: 2, isAudioClip: true });

      expect(state).toStrictEqual(
        expect.objectContaining({ span: 2, unloopedEnd: 2, endMarker: 2 }),
      );
    });

    describe("a transposed unwarped clip", () => {
      // A second of sample covers 2 beats at 120 BPM, divided by the transpose
      // factor: +12 halves it, -12 doubles it, and cents are fractions of that.
      it.each([
        [12, 0],
        [-12, 0],
        [3, 25],
        [0, -50],
      ])("shortens at %d semitones and %d cents", (pitchCoarse, pitchFine) => {
        const { clip, state } = fakeArrangementClip({
          looping: false,
          warping: false,
          unloopedEnd: 10,
          endMarker: 10,
          span: 20 / 2 ** ((pitchCoarse + pitchFine / 100) / 12),
          pitchCoarse,
          pitchFine,
        });

        expect(
          resizeArrangementClip({ clip, spanBeats: 8, isAudioClip: true }),
        ).toBeCloseTo(8, 10);
        expect(state.unloopedEnd).toBeCloseTo(
          4 * 2 ** ((pitchCoarse + pitchFine / 100) / 12),
          10,
        );
      });

      it("lengthens a transposed clip made before another clip", () => {
        // +12: the 10 s sample is 10 beats; the clip spans 8 of them.
        const { clip, state, set } = fakeArrangementClip({
          looping: false,
          warping: false,
          unloopedEnd: 10,
          endMarker: 10,
          span: 8,
          pitchCoarse: 12,
        });
        const live = set.getMockImplementation() as (
          property: string,
          value: number,
        ) => void;

        set.mockImplementation((property: string, value: number) => {
          if (!(property === "loop_end" && value === state.unloopedEnd)) {
            live(property, value);
          }
        });

        expect(
          resizeArrangementClip({ clip, spanBeats: 10, isAudioClip: true }),
        ).toBe(10);
      });
    });

    describe("an unwarped clip that spans less than its sample", () => {
      // A 20 s sample is 36 beats at 108 BPM. The clip was made before another
      // clip, so it spans 32 beats while its markers still cover all 20 s.
      const clipped = () => {
        setTempo(108);

        return fakeArrangementClip({
          looping: false,
          warping: false,
          unloopedEnd: 20,
          endMarker: 20,
          span: 32,
          beatsPerSecond: 1.8,
        });
      };

      it("shortens to the span asked for, not the span scaled by 36/32", () => {
        const { clip, state } = clipped();

        expect(
          resizeArrangementClip({ clip, spanBeats: 8, isAudioClip: true }),
        ).toBe(8);
        expect(state.unloopedEnd).toBeCloseTo(8 / 1.8);
        expect(state.endMarker).toBeCloseTo(8 / 1.8);
      });

      it("lengthens past its span when Live ignores a loop_end it already has", () => {
        const { clip, state, set } = clipped();
        const live = set.getMockImplementation() as (
          property: string,
          value: number,
        ) => void;

        set.mockImplementation((property: string, value: number) => {
          if (!(property === "loop_end" && value === state.unloopedEnd)) {
            live(property, value);
          }
        });

        expect(
          resizeArrangementClip({ clip, spanBeats: 36, isAudioClip: true }),
        ).toBe(36);
        expect(
          set.mock.calls.filter(([property]) => property === "loop_end"),
        ).toStrictEqual([
          ["loop_end", 10],
          ["loop_end", 20],
        ]);
      });

      it("writes the old loop_end back when the target write throws after the half", () => {
        const { clip, state, set } = clipped();
        const live = set.getMockImplementation() as (
          property: string,
          value: number,
        ) => void;
        let writes = 0;

        set.mockImplementation((property: string, value: number) => {
          if (property !== "loop_end") {
            live(property, value);

            return;
          }

          writes += 1;

          // The half lands (and shrinks the clip); the target is refused; the
          // write back lands.
          if (writes === 2) {
            throw new Error("refused");
          }

          live(property, value);
        });

        expect(() =>
          resizeArrangementClip({ clip, spanBeats: 36, isAudioClip: true }),
        ).toThrow("refused");
        expect(
          set.mock.calls.filter(([property]) => property === "loop_end"),
        ).toStrictEqual([
          ["loop_end", 10],
          ["loop_end", 20],
          ["loop_end", 20],
        ]);
        expect(state.unloopedEnd).toBe(20);
      });

      it("still throws the target's error when the write back throws too", () => {
        const { clip, set } = clipped();
        const live = set.getMockImplementation() as (
          property: string,
          value: number,
        ) => void;
        let writes = 0;

        set.mockImplementation((property: string, value: number) => {
          if (property === "loop_end" && ++writes > 1) {
            throw new Error(`refused ${writes}`);
          }

          live(property, value);
        });

        expect(() =>
          resizeArrangementClip({ clip, spanBeats: 36, isAudioClip: true }),
        ).toThrow("refused 2");
      });

      it("writes loop_end once when it changes the span", () => {
        const { clip, set } = clipped();

        resizeArrangementClip({ clip, spanBeats: 8, isAudioClip: true });

        expect(
          set.mock.calls.filter(([property]) => property === "loop_end"),
        ).toHaveLength(1);
      });
    });
  });
});
