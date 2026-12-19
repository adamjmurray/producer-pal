// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import { readOneClip } from "#src/tools/clip/read/read-clip.ts";
import {
  createTestNote,
  expectGetNotesExtendedCall,
  registerDrumRackTrack,
  setupMidiClipMock,
} from "./read-clip-test-helpers.ts";

function setupAndReadClipWithStateFlags(
  flagValue: 0 | 1,
): ReturnType<typeof readOneClip> {
  setupMidiClipMock({
    trackIndex: 0,
    sceneIndex: 0,
    clipProps: {
      is_midi_clip: 1,
      is_recording: flagValue,
      is_overdubbing: flagValue,
      muted: flagValue,
      signature_numerator: 4,
      signature_denominator: 4,
      length: 4,
      start_marker: 0,
      loop_start: 0,
    },
  });

  return readOneClip({ trackIndex: 0, sceneIndex: 0, include: [] });
}

describe("readOneClip", () => {
  // E2E test with real bar|beat notation
  it("detects drum tracks and uses the drum-specific notation conversion (e2e)", () => {
    registerDrumRackTrack();
    const clip = setupMidiClipMock({
      trackIndex: 0,
      sceneIndex: 0,
      notes: [
        {
          note_id: 1,
          pitch: 36,
          start_time: 0,
          duration: 0.25,
          velocity: 100,
          probability: 1.0,
          velocity_deviation: 0,
        },
        {
          note_id: 2,
          pitch: 38,
          start_time: 1,
          duration: 0.25,
          velocity: 90,
          probability: 1.0,
          velocity_deviation: 0,
        },
        {
          note_id: 3,
          pitch: 36,
          start_time: 2,
          duration: 0.25,
          velocity: 100,
          probability: 1.0,
          velocity_deviation: 0,
        },
        {
          note_id: 4,
          pitch: 38,
          start_time: 3,
          duration: 0.25,
          velocity: 90,
          probability: 1.0,
          velocity_deviation: 0,
        },
      ],
      clipProps: {
        is_midi_clip: 1,
        is_triggered: 1,
        signature_numerator: 4,
        signature_denominator: 4,
        length: 4,
        start_marker: 1,
        end_marker: 5,
        loop_start: 1,
        loop_end: 5,
      },
    });

    const result = readOneClip({
      trackIndex: 0,
      sceneIndex: 0,
      include: ["timing", "notes"],
    });

    expectGetNotesExtendedCall(clip, 4, 1);

    expect(result).toStrictEqual({
      id: "live_set/tracks/0/clip_slots/0/clip",
      type: "midi",
      name: "Test Clip",
      path: "t0/s0",
      timeSignature: "4/4",
      looping: false,
      start: "1|2",
      end: "2|2", // end_marker (5 beats = 2|2)
      length: "1bar",
      triggered: true,
      notes: "v100 n/16 C1 1|1,3\nv90 D1 1|2,4",
      unplayedNotes: 1,
      plays: "1|2-2|2",
    });
  });

  it("spells a negative deviation as a descending velocity range", () => {
    setupMidiClipMock({
      trackIndex: 0,
      sceneIndex: 0,
      notes: [
        {
          ...createTestNote({ startTime: 0 }),
          note_id: 1,
          velocity_deviation: -20,
        },
      ],
      clipProps: {
        is_midi_clip: 1,
        signature_numerator: 4,
        signature_denominator: 4,
        length: 4,
        start_marker: 0,
        loop_start: 0,
        loop_end: 4,
        end_marker: 4,
      },
    });

    const result = readOneClip({
      trackIndex: 0,
      sceneIndex: 0,
      include: ["notes"],
    });

    expect(result.notes).toBe("v100-80 n/4 C3 1|1");
  });

  it("omits name when empty string", () => {
    setupMidiClipMock({
      trackIndex: 0,
      sceneIndex: 0,
      notes: [],
      clipProps: {
        is_midi_clip: 1,
        name: "",
        signature_numerator: 4,
        signature_denominator: 4,
        length: 5,
        start_marker: 1,
        loop_start: 1,
        loop_end: 6,
        end_marker: 6,
        looping: 0,
      },
    });

    const result = readOneClip({ trackIndex: 0, sceneIndex: 0, include: [] });

    expect(result).toStrictEqual({
      id: "live_set/tracks/0/clip_slots/0/clip",
      type: "midi",
      // name omitted when empty
      path: "t0/s0",
    });
  });

  it("omits firstStart when it equals start", () => {
    setupMidiClipMock({
      trackIndex: 0,
      sceneIndex: 0,
      clipProps: {
        is_midi_clip: 1,
        signature_numerator: 4,
        signature_denominator: 4,
        length: 8,
        start_marker: 4, // "2|1" - same as loop_start
        loop_start: 4, // "2|1"
        loop_end: 12,
        end_marker: 12,
        looping: 1,
      },
    });

    const result = readOneClip({
      trackIndex: 0,
      sceneIndex: 0,
      include: ["timing"],
    });

    expect(result.start).toBe("2|1");
    expect(result.firstStart).toBeUndefined(); // Omitted when it equals start
  });

  it("includes firstStart when it differs from start", () => {
    setupMidiClipMock({
      trackIndex: 0,
      sceneIndex: 0,
      clipProps: {
        is_midi_clip: 1,
        signature_numerator: 4,
        signature_denominator: 4,
        length: 16,
        start_marker: 8, // "3|1" - playback offset
        loop_start: 0, // "1|1" - loop start
        loop_end: 16,
        end_marker: 16,
        looping: 1,
      },
    });

    const result = readOneClip({
      trackIndex: 0,
      sceneIndex: 0,
      include: ["timing"],
    });

    expect(result.start).toBe("1|1"); // loop_start
    expect(result.firstStart).toBe("3|1"); // Included because it differs from start
  });

  it("includes recording, overdubbing, and muted when true", () => {
    const result = setupAndReadClipWithStateFlags(1);

    expect(result.recording).toBe(true);
    expect(result.overdubbing).toBe(true);
    expect(result.muted).toBe(true);
  });

  it("omits recording, overdubbing, and muted when false", () => {
    const result = setupAndReadClipWithStateFlags(0);

    expect(result.recording).toBeUndefined();
    expect(result.overdubbing).toBeUndefined();
    expect(result.muted).toBeUndefined();
  });

  it("includes all available options when '*' is used", () => {
    setupMidiClipMock({
      trackIndex: 0,
      sceneIndex: 0,
      notes: [
        {
          pitch: 60,
          start_time: 0,
          duration: 1,
          velocity: 100,
          probability: 1.0,
          velocity_deviation: 0,
        },
        {
          pitch: 64,
          start_time: 2,
          duration: 1,
          velocity: 80,
          probability: 1.0,
          velocity_deviation: 0,
        },
      ],
      clipProps: {
        is_midi_clip: 1,
        name: "Wildcard Test Clip",
        looping: 1,
        is_playing: 0,
        signature_numerator: 4,
        signature_denominator: 4,
        length: 4,
        start_marker: 1,
        end_marker: 5,
        loop_start: 1,
        loop_end: 5,
      },
    });

    // Test with '*' - should include everything
    const resultWildcard = readOneClip({
      trackIndex: 0,
      sceneIndex: 0,
      include: ["*"],
    });

    // Test explicit list - should produce identical result
    const resultExplicit = readOneClip({
      trackIndex: 0,
      sceneIndex: 0,
      include: ["sample", "notes", "color", "timing", "warp"],
    });

    // Results should be identical
    expect(resultWildcard).toStrictEqual(resultExplicit);

    // Verify key properties are included
    expect(resultWildcard).toStrictEqual(
      expect.objectContaining({
        id: "live_set/tracks/0/clip_slots/0/clip",
        type: "midi",
        name: "Wildcard Test Clip",
        notes: expect.any(String),
      }),
    );

    // Verify notes are included
    expect(resultWildcard.notes).toBe("v100 n/4 C3 1|1\nv80 E3 1|3");
  });

  it("reads G8 (MIDI note 127) correctly by calling Live API with pitch range 0-128", () => {
    const clip = setupMidiClipMock({
      trackIndex: 0,
      sceneIndex: 0,
      notes: [
        {
          note_id: 1,
          pitch: 127, // G8 - highest MIDI note
          start_time: 0,
          duration: 1,
          velocity: 100,
          probability: 1.0,
          velocity_deviation: 0,
        },
      ],
      clipProps: {
        signature_numerator: 4,
        signature_denominator: 4,
        length: 4,
        start_marker: 0,
        end_marker: 4,
        loop_start: 0,
        loop_end: 4,
      },
    });

    const result = readOneClip({
      trackIndex: 0,
      sceneIndex: 0,
      include: ["timing", "notes"],
    });

    // Verify get_notes_extended is called with upper bound of 128 (exclusive), not 127
    expectGetNotesExtendedCall(clip);

    expect(result).toStrictEqual({
      id: "live_set/tracks/0/clip_slots/0/clip",
      name: "Test Clip",
      type: "midi",
      path: "t0/s0",
      timeSignature: "4/4",
      looping: false,
      start: "1|1", // start_marker (0 = 1|1)
      end: "2|1", // end_marker (4 = 2|1)
      length: "1bar",
      notes: "v100 n/4 G8 1|1",
    });
  });

  it("reads a clip whose note dictionary has no notes in it", () => {
    // Live always answers with a notes key, but reading them has never assumed
    // it: the serializers all treat nothing to spell as "", not an error.
    registerMockObject("emptyDict", {
      path: livePath.track(0).clipSlot(0).clip(),
      type: "Clip",
      properties: { is_midi_clip: 1, length: 4 },
      methods: { get_notes_extended: () => JSON.stringify({}) },
    });

    const result = readOneClip({
      trackIndex: 0,
      sceneIndex: 0,
      include: ["notes"],
    });

    expect(result.notes).toBeUndefined();
  });

  it("reads notes in a clip whose region doesn't start at 1|1", () => {
    // A clip created at 5|1 keeps its region and its notes at beat 16. Like
    // Live, the mock only answers with notes inside the window asked for.
    const note = createTestNote({ pitch: 60, startTime: 16 });
    const clip = setupMidiClipMock({
      clipProps: {
        length: 4,
        start_marker: 16,
        end_marker: 20,
        loop_start: 16,
        loop_end: 20,
      },
    });

    clip.call.mockImplementation((method: string, ...args: unknown[]) => {
      const [, , fromTime = 0, span = 0] = args as number[];
      const inWindow = fromTime <= 16 && fromTime + span > 16;

      return method === "get_notes_extended"
        ? JSON.stringify({ notes: inWindow ? [note] : [] })
        : null;
    });

    const result = readOneClip({
      trackIndex: 1,
      sceneIndex: 1,
      include: ["notes"],
    });

    expect(result.notes).toBe("v100 n/4 C3 5|1");
  });
});
