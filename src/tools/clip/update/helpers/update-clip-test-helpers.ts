// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { MockSequence } from "#src/test/mocks/mock-live-api-property-helpers.ts";
import { type ClipReasons } from "./entries/clip-reasons.ts";
import { expect, vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  createNoteTrackingMethods,
  requireMockTrack,
} from "#src/test/helpers/mock-registry-test-helpers.ts";
import {
  lookupMockObject,
  type RegisteredMockObject,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import * as scratchClips from "#src/tools/shared/arrangement/helpers/scratch-clips.ts";

interface NoteOptions {
  /** Note duration in beats */
  duration?: number;
  /** Note velocity (0-127) */
  velocity?: number;
  /** Note probability (0-1) */
  probability?: number;
  /** Velocity deviation (-127 to 127) */
  velocityDeviation?: number;
}

interface Note {
  pitch: number;
  start_time: number;
  duration: number;
  velocity: number;
  probability: number;
  velocity_deviation: number;
}

/**
 * Creates a standard MIDI note object for testing.
 * @param pitch - MIDI pitch (e.g., 60 = C3)
 * @param startTime - Start time in beats
 * @param opts - Additional note properties
 * @param opts.duration - Note duration in beats
 * @param opts.velocity - Note velocity (0-127)
 * @param opts.probability - Note probability (0-1)
 * @param opts.velocityDeviation - Velocity deviation (-127 to 127)
 * @returns Note object for Live API
 */
export function note(
  pitch: number,
  startTime = 0,
  opts: NoteOptions = {},
): Note {
  return {
    pitch,
    start_time: startTime,
    duration: opts.duration ?? 1,
    velocity: opts.velocity ?? 100,
    probability: opts.probability ?? 1,
    velocity_deviation: opts.velocityDeviation ?? 0,
  };
}

/**
 * Shared mock context for update-clip tests
 */
export const mockContext = {
  silenceWavPath: "/tmp/test-silence.wav",
};

export interface UpdateClipMocks {
  clip123: RegisteredMockObject;
  clip456: RegisteredMockObject;
  clip789: RegisteredMockObject;
  clip999: RegisteredMockObject;
}

/**
 * Set up a clip mock's call method to track merge-mode note operations.
 * get_notes_extended returns existing notes initially, then added notes after add_new_notes is called.
 * @param clip - Registered mock clip
 * @param existingNotes - Notes to return on first get_notes_extended call (default: empty)
 * @returns Object with getter for the added notes array
 */
export function mockMergeNoteTracking(
  clip: RegisteredMockObject,
  existingNotes: unknown[] = [],
): { getAddedNotes: () => unknown[] } {
  let addedNotes: unknown[] = [];

  clip.call.mockImplementation((method: string, ...args: unknown[]) => {
    if (method === "add_new_notes") {
      const arg = args[0] as { notes?: unknown[] } | undefined;

      addedNotes = arg?.notes ?? [];
    } else if (method === "get_notes_extended") {
      if (addedNotes.length === 0) {
        return JSON.stringify({ notes: existingNotes });
      }

      return JSON.stringify({ notes: addedNotes });
    }

    return {};
  });

  return { getAddedNotes: () => addedNotes };
}

/**
 * Setup function for mock Live API implementations used across update-clip tests.
 * Registers 4 clip objects with note tracking. Should be called in beforeEach.
 * @returns Mocks for the 4 registered clip objects
 */
export function setupUpdateClipMocks(): UpdateClipMocks {
  return {
    clip123: registerMockObject("123", {
      path: livePath.track(0).clipSlot(0).clip(),
      methods: createNoteTrackingMethods(),
    }),
    clip456: registerMockObject("456", {
      path: livePath.track(1).clipSlot(1).clip(),
      methods: createNoteTrackingMethods(),
    }),
    clip789: registerMockObject("789", {
      path: livePath.track(2).arrangementClip(0),
      methods: createNoteTrackingMethods(),
    }),
    clip999: registerMockObject("999", {
      path: livePath.track(3).arrangementClip(1),
      methods: createNoteTrackingMethods(),
    }),
  };
}

/**
 * Register arrangement clip path for tests. Also registers LiveSet and Track objects
 * for production code lookups. Re-registers each clipId with the arrangement path.
 * @param trackIndex - Track index
 * @param clipIds - Arrangement clip IDs. First entry is source clip; remaining
 * entries are the duplicate clip IDs expected in call order.
 * @returns Map of clip ID to registered mock (re-registered clips have fresh mocks)
 */
export function setupArrangementClipPath(
  trackIndex: number,
  clipIds: string[],
): Map<string, RegisteredMockObject> {
  registerMockObject("live-set", {
    path: "live_set",
    type: "Song",
    properties: { tempo: 120 },
  });
  const clips = new Map<string, RegisteredMockObject>();
  const duplicateIds = clipIds.slice(1);
  let duplicateIndex = 0;
  let tempMidiCounter = 0;

  for (const id of clipIds) {
    const clip = setupArrangementClip(trackIndex, id);

    clips.set(id, clip);
  }

  registerMockObject(`track-${trackIndex}`, {
    path: livePath.track(trackIndex),
    type: "Track",
    properties: {
      track_index: trackIndex,
    },
    methods: {
      duplicate_clip_to_arrangement: (_sourceId, startTime) => {
        const id = duplicateIds[duplicateIndex];

        if (id == null) {
          throw new Error(
            `Test setup error: missing duplicate clip ID for call ${String(duplicateIndex + 1)} on track ${String(trackIndex)}`,
          );
        }

        duplicateIndex += 1;
        // Live lands the copy where it was asked for, and a result reads the
        // position back off the clip to spell its path.
        const copy = clips.get(id);

        if (copy != null) {
          copy.properties.start_time = startTime;
        }

        return `id ${id}`;
      },
      create_midi_clip: () => {
        tempMidiCounter += 1;

        const tempId = `temp_midi_${String(tempMidiCounter)}`;

        registerMockObject(tempId, { type: "Clip" });

        return `id ${tempId}`;
      },
      delete_clip: () => null,
    },
  });

  return clips;
}

function setupArrangementClip(
  trackIndex: number,
  id: string,
): RegisteredMockObject {
  return registerMockObject(id, {
    path: livePath.track(trackIndex).arrangementClip(0),
    type: "Clip",
    properties: {},
    methods: createNoteTrackingMethods(),
  });
}

/**
 * Setup a single arrangement clip "789" with track mock and assertions.
 * Combines setupArrangementClipPath, requireMockTrack, and null guard.
 * @param trackIndex - Track index (default 0)
 * @returns sourceClip and track mocks
 */
export function setupSingleArrangementClip(trackIndex = 0): {
  sourceClip: RegisteredMockObject;
  track: RegisteredMockObject;
} {
  const clips = setupArrangementClipPath(trackIndex, ["789"]);
  const sourceClip = clips.get("789");
  const track = requireMockTrack(trackIndex);

  expect(sourceClip).toBeDefined();

  if (sourceClip == null) {
    throw new Error("Expected source clip mock for 789");
  }

  return { sourceClip, track };
}

/**
 * Assert that source clip end_marker was set correctly.
 * @param clip - Registered mock clip
 * @param expectedEndMarker - Expected end marker value
 */
export function assertSourceClipEndMarker(
  clip: RegisteredMockObject,
  expectedEndMarker: number,
): void {
  expect(clip.set).toHaveBeenCalledWith("end_marker", expectedEndMarker);
}

interface MidiClipMockOptions {
  /** Whether clip is looping (0 or 1) */
  looping?: number;
  /** Clip length in beats */
  length?: number;
  [key: string]: unknown;
}

/**
 * Set up arrangement clip path and audio clip mock in one call.
 * Combines setupArrangementClipPath, clip lookup, assertion, and setupArrangementAudioClipMock.
 * @param trackIndex - Track index
 * @param clipId - Clip ID
 * @param audioOpts - Audio clip mock options
 * @returns The configured clip mock
 */
export function setupArrangementAudioClip(
  trackIndex: number,
  clipId: string,
  audioOpts: Record<string, unknown>,
): RegisteredMockObject {
  const clips = setupArrangementClipPath(trackIndex, [clipId]);
  const clip = clips.get(clipId);

  if (clip == null) {
    throw new Error(`Clip ${clipId} not found in arrangement clip path setup`);
  }

  setupArrangementAudioClipMock(clip, audioOpts);

  return clip;
}

/**
 * Override a clip's get mock for a standard session MIDI clip.
 * Preserves the clip's call mock (e.g., note tracking from setupUpdateClipMocks).
 * @param clip - Registered mock clip
 * @param opts - Additional clip properties
 * @param opts.looping - Whether clip is looping (0 or 1)
 * @param opts.length - Clip length in beats
 */
export function setupMidiClipMock(
  clip: RegisteredMockObject,
  opts: MidiClipMockOptions = {},
): void {
  // A real clip always has a length, and duplicateLoop reports it. Without a
  // default the result reads back "0bar" and looks like a bug in the code
  // under test rather than a gap in the fixture.
  const length = opts.length ?? 8;

  clip.get.mockImplementation(
    clipGet(clip, {
      is_arrangement_clip: 0,
      is_midi_clip: 1,
      signature_numerator: 4,
      signature_denominator: 4,
      length,
      // The region a clip of that length plays. Without it every note reads as
      // outside the region and the report would flag each one.
      end_marker: length,
      loop_end: length,
      ...opts,
    }),
  );
}

/**
 * Override a clip's get mock for a standard session audio clip.
 * Preserves the clip's call mock (e.g., note tracking from setupUpdateClipMocks).
 * @param clip - Registered mock clip
 * @param opts - Additional clip properties
 */
export function setupAudioClipMock(
  clip: RegisteredMockObject,
  opts: Record<string, unknown> = {},
): void {
  clip.get.mockImplementation(
    clipGet(clip, {
      is_arrangement_clip: 0,
      is_midi_clip: 0,
      is_audio_clip: 1,
      // Warped by default: markers are beats, like every other clip type.
      // Override to 0 for the seconds-valued markers of an unwarped clip.
      warping: 1,
      signature_numerator: 4,
      signature_denominator: 4,
      ...opts,
    }),
  );
}

/**
 * Override a clip's get mock for an arrangement audio clip.
 * @param clip - Registered mock clip
 * @param opts - Additional clip properties
 */
export function setupArrangementAudioClipMock(
  clip: RegisteredMockObject,
  opts: Record<string, unknown> = {},
): void {
  setupAudioClipMock(clip, {
    is_arrangement_clip: 1,
    ...opts,
  });
}

/**
 * Override a clip's get mock for an arrangement MIDI clip.
 * @param clip - Registered mock clip
 * @param opts - Additional clip properties
 */
export function setupArrangementMidiClipMock(
  clip: RegisteredMockObject,
  opts: MidiClipMockOptions = {},
): void {
  setupMidiClipMock(clip, {
    is_arrangement_clip: 1,
    ...opts,
  });
}

/**
 * Set up properties on a mock object, preserving existing property logic for
 * properties not specified in `props`. Supports MockSequence.
 * @param mock - Registered mock object
 * @param props - Properties to set on the mock
 */
export function setupMockProperties(
  mock: RegisteredMockObject,
  props: Record<string, unknown>,
): void {
  const fallbackGet = mock.get.getMockImplementation();

  mock.get.mockImplementation(
    createPropertyGetImpl(props, fallbackGet ?? undefined),
  );
}

/**
 * A clip's `get`: what the code under test wrote to it, as Live answers when it
 * takes a write as asked, then the fixture's pinned properties, then what the
 * registration kept.
 * @param clip - Registered mock clip
 * @param pinned - Properties the fixture pins
 * @returns Mock implementation function for clip.get
 */
function clipGet(
  clip: RegisteredMockObject,
  pinned: Record<string, unknown>,
): (prop: string) => unknown[] {
  const written = new Map<string, unknown>();
  const get = createPropertyGetImpl(pinned, storedPropertyGet(clip));

  clip.set.mockImplementation((prop: string, value: unknown) => {
    written.set(prop, value);
  });

  return (prop) => (written.has(prop) ? [written.get(prop)] : get(prop));
}

/**
 * Read a property the registration itself kept, so a clip reads back what the
 * code under test wrote to it (setColor, above all).
 * @param clip - Registered mock clip
 * @returns Fallback for properties the fixture doesn't pin
 */
function storedPropertyGet(
  clip: RegisteredMockObject,
): (prop: string) => unknown[] {
  return (prop: string) => {
    const stored = clip.properties[prop];

    return [stored === undefined ? 0 : stored];
  };
}

/**
 * Create a mock get implementation that returns property values with MockSequence support.
 * @param properties - Property name to value map
 * @param fallback - Optional fallback for unrecognized properties
 * @returns Mock implementation function for clip.get
 */
function createPropertyGetImpl(
  properties: Record<string, unknown>,
  fallback?: (prop: string) => unknown[],
): (prop: string) => unknown[] {
  const callCounts: Record<string, number> = {};

  return (prop: string) => {
    const value = properties[prop];

    if (value !== undefined) {
      if (value instanceof MockSequence) {
        const index = callCounts[prop] ?? 0;

        callCounts[prop] = index + 1;

        return [value[index]];
      }

      return [value];
    }

    if (fallback) {
      return fallback(prop);
    }

    return [0];
  };
}

/**
 * Set up mocks for session-based file content boundary detection.
 * @param fileContentBoundary - File's actual content length (returned by getProperty("end_marker"))
 * @returns Mock objects for assertions
 */
export function setupSessionBoundaryMock(fileContentBoundary = 8.0) {
  const sessionClip = {
    id: "session-temp",
    set: vi.fn(),
    getProperty: vi.fn().mockImplementation((prop: string) => {
      if (prop === "end_marker") {
        return fileContentBoundary;
      }

      return null;
    }),
  };
  const clipSlot = {
    call: vi.fn(),
  };
  const mockCreate = vi
    .spyOn(scratchClips, "createAudioClipInSession")
    .mockReturnValue({
      clip: sessionClip as unknown as LiveAPI,
      slot: clipSlot as unknown as LiveAPI,
    });

  return { mockCreate, sessionClip, clipSlot };
}

/**
 * Assert that session-based file boundary detection ran correctly.
 * Verifies the session clip was created for boundary detection and cleaned up.
 * @param mockCreate - Spy on createAudioClipInSession
 * @param clipSlot - Mock clip slot with a call method
 * @param clipSlot.call - Mock function for clip slot calls
 * @param filePath - Expected audio file path
 */
export function assertBoundaryDetection(
  mockCreate: ReturnType<typeof vi.spyOn>,
  clipSlot: { call: ReturnType<typeof vi.fn> },
  filePath = "/audio/test.wav",
): void {
  const args = [expect.anything(), 1, filePath, expect.any(Function)];

  expect(mockCreate).toHaveBeenCalledWith(...args);
  expect(clipSlot.call).toHaveBeenCalledWith("delete_clip");
}

/**
 * The note write a clip gets: everything in the window removed, then the given
 * list added. The window varies with clip length; clip-notes.test.ts pins it.
 * @param clip - The clip mock
 * @param notes - The notes that should have been added
 */
export function expectNotesWritten(
  clip: RegisteredMockObject,
  notes: unknown[],
): void {
  expect(clip.call).toHaveBeenCalledWith(
    "remove_notes_extended",
    0,
    128,
    expect.any(Number),
    expect.any(Number),
  );
  expect(clip.call).toHaveBeenCalledWith("add_new_notes", { notes });
}

/**
 * A clip holding more content than the target extends in place: end_marker is
 * left alone, loop_end moves to the target, and one clip comes back
 * (a lone target comes back unwrapped).
 * @param clip - The clip mock
 * @param result - The updateClip response
 * @param clipId - The clip id the response should name
 * @param loopEnd - Where loop_end should land, in beats
 */
export function expectExtendedInPlace(
  clip: RegisteredMockObject,
  result: unknown,
  clipId: string,
  loopEnd: number,
): void {
  expect(clip.set).not.toHaveBeenCalledWith("end_marker", expect.anything());
  expect(clip.set).toHaveBeenCalledWith("loop_end", loopEnd);
  expect(result).toStrictEqual({ id: clipId, path: "t0[1|1]" });
}

/**
 * Stand in for what rescanSplitClips sees after a split: the track's
 * arrangement_clips answers with one real fresh clip plus a non-existent one
 * (id "0") that the exists() filter has to drop.
 * @param freshClipId - Id to register the real fresh clip under
 */
export function stubSplitRescan(freshClipId: string): void {
  registerMockObject(freshClipId, {
    path: livePath.track(0).arrangementClip(2),
    type: "Clip",
    properties: {
      start_time: 0.0,
      is_midi_clip: 1,
      is_audio_clip: 0,
      is_arrangement_clip: 1,
    },
  });

  const trackMock = lookupMockObject("track_0", livePath.track(0));
  const origGet = trackMock?.get.getMockImplementation();

  trackMock?.get.mockImplementation((prop: string) => {
    if (prop === "arrangement_clips") {
      return ["id", freshClipId, "id", "0"];
    }

    return origGet ? origGet(prop) : [0];
  });
}

/**
 * What one clip's own entry will say about its update, for a test driving a
 * helper that collects the reasons out of band.
 * @param reasons - What each clip had to say
 * @param clipId - The clip
 * @returns Its reasons, joined the way the entry reads them
 */
export function joinedClipReason(reasons: ClipReasons, clipId: string): string {
  return (reasons.said.get(clipId) ?? []).join("; ");
}

/**
 * Assert a clip got no writes.
 * @param clip - The clip mock to check
 */
export function expectClipUntouched(
  clip: UpdateClipMocks[keyof UpdateClipMocks],
): void {
  expect(clip.set).not.toHaveBeenCalled();

  const calls = clip.call.mock.calls.map(([method]) => method);

  expect(
    calls.filter((method) => method !== "get_notes_extended"),
  ).toStrictEqual([]);
}
