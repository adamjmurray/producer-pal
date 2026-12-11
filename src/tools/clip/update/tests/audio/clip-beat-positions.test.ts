// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import { calculateBeatPositions } from "../../helpers/clip-beat-positions.ts";
import {
  capturedWarnings,
  clearCapturedWarnings,
} from "#src/shared/max/v8-warning-capture.ts";
import {
  type ClipReasons,
  newClipReasons,
} from "../../helpers/entries/clip-reasons.ts";

describe("clip-beat-positions", () => {
  let reasons: ClipReasons;

  beforeEach(() => {
    vi.clearAllMocks();
    reasons = newClipReasons();
  });

  /**
   * A clip stub answering only the properties calculateBeatPositions reads;
   * anything else reads 0, matching the Live API's numeric default.
   * @param props - The property values this case pins
   * @returns A clip stub for the `clip` argument
   */
  const clipStub = (props: Record<string, number>): LiveAPI =>
    ({
      id: "123",
      getProperty: vi.fn((prop: string) => props[prop] ?? 0),
    }) as unknown as LiveAPI;

  type CalcParams = Parameters<typeof calculateBeatPositions>[0];

  /**
   * Call calculateBeatPositions with the 4/4, looping, unclamped defaults every
   * case here shares, so each test shows only what it varies.
   * @param overrides - The params this case pins (clip is always required)
   * @returns The computed beat positions
   */
  const calcPositions = (
    overrides: Partial<CalcParams> & Pick<CalcParams, "clip">,
  ): ReturnType<typeof calculateBeatPositions> =>
    calculateBeatPositions({
      timeSigNumerator: 4,
      timeSigDenominator: 4,
      isLooping: true,
      wasLooping: overrides.isLooping ?? true,
      beatsPerMarkerUnit: 1,
      markerClampSeconds: 0,
      reasons,
      ...overrides,
    });

  describe("calculateBeatPositions", () => {
    it("reports firstStart past end_marker on the clip's entry", () => {
      const mockClip = clipStub({
        end_marker: 4, // 1 bar at 4/4
      });

      const result = calcPositions({
        firstStart: "3|1", // 8 beats > end_marker (4)
        clip: mockClip,
      });

      expect(reasons.said.get("123")?.join("; ")).toBe(
        "firstStart ignored: past the clip's content end",
      );
      expect(capturedWarnings()).toHaveLength(0);
      expect(result.startMarkerBeats).toBeNull();
      expect(result.firstStartBeats).toBe(8); // Still calculated, just not applied
      // It counts as no work, so a call with nothing else skips the clip.
      expect([...(reasons.ignoredParams.get("123") ?? [])]).toStrictEqual([
        "firstStart",
      ]);
      expect(reasons.refused.has("123")).toBe(true);
    });

    it("should set startMarkerBeats when firstStart is within end_marker", () => {
      clearCapturedWarnings();

      const mockClip = clipStub({
        end_marker: 8, // 2 bars at 4/4
      });

      const result = calcPositions({
        firstStart: "1|3", // 2 beats < end_marker (8)
        clip: mockClip,
      });

      expect(capturedWarnings()).toHaveLength(0);
      expect(result.startMarkerBeats).toBe(2);
      expect(result.firstStartBeats).toBe(2);
    });

    it("rejects a 0-indexed start with the 1-indexing steer (parity with create-clip)", () => {
      const mockClip = clipStub({});

      expect(() =>
        calcPositions({
          start: "1|0",
          clip: mockClip,
        }),
      ).toThrow(/beats are 1-indexed/);
    });

    it("rejects a 0-indexed firstStart with the 1-indexing steer", () => {
      const mockClip = clipStub({});

      expect(() =>
        calcPositions({
          firstStart: "0|1",
          clip: mockClip,
        }),
      ).toThrow(/bars are 1-indexed/);
    });

    it("should not warn when start exceeds end_marker (silent skip intentional)", () => {
      clearCapturedWarnings();

      const mockClip = clipStub({
        end_marker: 4, // 1 bar at 4/4
        loop_end: 32,
      });

      const result = calcPositions({
        start: "3|1", // 8 beats > end_marker (4), but no warning for start param
        clip: mockClip,
      });

      // No warning for start param - silent skip is intentional
      expect(capturedWarnings()).toHaveLength(0);
      expect(result.startMarkerBeats).toBeNull();
      expect(result.startBeats).toBe(8);
    });

    it("treats firstStart AT the end_marker as out of bounds (strict <, not <=)", () => {
      // firstStartBeats === end_marker: the strict `<` rejects it, says so on
      // the clip's entry, and leaves start_marker unset. `<=` would wrongly
      // accept it and return the value with no reason.
      const mockClip = clipStub({ end_marker: 4 });

      const result = calcPositions({
        firstStart: "2|1", // exactly 4 beats == end_marker (4)
        clip: mockClip,
      });

      expect(result.firstStartBeats).toBe(4);
      expect(result.startMarkerBeats).toBeNull();
      expect(reasons.said.get("123")?.join("; ")).toContain(
        "firstStart ignored",
      );
    });

    it("treats start AT the end_marker as out of bounds (strict <, not <=)", () => {
      // startBeats === end_marker (no firstStart): strict `<` rejects it, so
      // start_marker stays null. Both `<=` and forcing the whole guard true
      // would return the start value instead.
      const mockClip = clipStub({ end_marker: 4 });

      const result = calcPositions({
        start: "2|1", // exactly 4 beats == end_marker (4)
        clip: mockClip,
        isLooping: false,
      });

      expect(result.startBeats).toBe(4);
      expect(result.startMarkerBeats).toBeNull();
      expect(capturedWarnings()).toHaveLength(0);
    });

    it("derives start from end_marker - length on non-looping clips (no drift warn)", () => {
      // start omitted + length given on a non-looping MIDI clip: startBeats =
      // end_marker - lengthBeats = 8 - 4 = 4 (a `+` gives 12). With start_marker
      // matching the derived start, abs diff is 0 so there is no drift warning
      // (a `+` inside abs(), or forcing the guard true, would warn).
      const mockClip = clipStub({
        end_marker: 8,
        start_marker: 4,
        is_midi_clip: 1,
      });

      const result = calcPositions({
        length: "1bar", // 4 beats at 4/4
        clip: mockClip,
        isLooping: false,
      });

      expect(result.startBeats).toBe(4);
      expect(result.endBeats).toBe(8);
      expect(capturedWarnings()).toHaveLength(0);
    });

    it("does not warn when derived-start drift is exactly SAME_TIME_EPSILON (strict >)", () => {
      // Derived start = 4 - 4 = 0; start_marker = -0.001 → abs diff == 0.001 ==
      // SAME_TIME_EPSILON exactly. The strict `>` does NOT warn at the boundary;
      // `>=` would.
      const mockClip = clipStub({
        end_marker: 4,
        start_marker: -0.001,
        is_midi_clip: 1,
      });

      const result = calcPositions({
        length: "1bar", // 4 beats → derived start = 4 - 4 = 0
        clip: mockClip,
        isLooping: false,
      });

      expect(result.startBeats).toBe(0);
      expect(capturedWarnings()).toHaveLength(0);
    });
  });

  describe("preserving the region across a loop toggle", () => {
    // Live keeps two regions and `looping` picks which one plays. Flipping it
    // reveals whatever the other pair last held instead of carrying the region
    // over, so a bare `looping` would silently resize the clip.

    it("carries the markers into the brace when looping switches on", () => {
      const mockClip = clipStub({
        start_marker: 0,
        end_marker: 2,
        loop_start: 0,
        loop_end: 8, // the stale brace Live would otherwise restore
      });

      const result = calcPositions({
        clip: mockClip,
        isLooping: true,
        wasLooping: false,
      });

      expect(result.startBeats).toBe(0);
      expect(result.endBeats).toBe(2);
      expect(result.startMarkerBeats).toBe(0);
    });

    it("carries a start marker that isn't zero into the brace too", () => {
      const mockClip = clipStub({
        start_marker: 1,
        end_marker: 3,
        loop_start: 0,
        loop_end: 8,
      });

      const result = calcPositions({
        clip: mockClip,
        isLooping: true,
        wasLooping: false,
      });

      expect(result.startBeats).toBe(1);
      expect(result.endBeats).toBe(3);
    });

    it("carries the brace into the markers when looping switches off", () => {
      const mockClip = clipStub({
        start_marker: 2,
        end_marker: 8, // the stale markers Live would otherwise restore
        loop_start: 0,
        loop_end: 4,
      });

      const result = calcPositions({
        clip: mockClip,
        isLooping: false,
        wasLooping: true,
      });

      expect(result.startBeats).toBe(0);
      expect(result.endBeats).toBe(4);
      expect(result.startMarkerBeats).toBe(0);
    });

    it("leaves the region alone when looping is unchanged", () => {
      const mockClip = clipStub({
        start_marker: 0,
        end_marker: 2,
        loop_start: 0,
        loop_end: 8,
      });

      const result = calcPositions({
        clip: mockClip,
        isLooping: true,
        wasLooping: true,
      });

      expect(result.startBeats).toBeNull();
      expect(result.endBeats).toBeNull();
    });

    it("lets an explicit start/length win over the preserved region", () => {
      const mockClip = clipStub({
        start_marker: 0,
        end_marker: 8,
        loop_start: 0,
        loop_end: 8,
      });

      const result = calcPositions({
        clip: mockClip,
        start: "2|1",
        length: "1bar",
        isLooping: true,
        wasLooping: false,
      });

      expect(result.startBeats).toBe(4);
      expect(result.endBeats).toBe(8);
    });

    it("derives an omitted start from the pair that is playing now", () => {
      // length without start, toggling to looping: the start has to come from
      // start_marker/end_marker, not from the brace `isLooping` now points at.
      const mockClip = clipStub({
        start_marker: 0,
        end_marker: 4,
        loop_start: 6, // stale brace: reading it here would give start 6
        loop_end: 10,
        is_midi_clip: 1,
      });

      const result = calcPositions({
        clip: mockClip,
        length: "1bar",
        isLooping: true,
        wasLooping: false,
      });

      expect(result.startBeats).toBe(0);
      expect(result.endBeats).toBe(4);
    });
  });
});
