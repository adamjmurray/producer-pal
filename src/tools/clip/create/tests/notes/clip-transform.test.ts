// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic), Claude Code (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import { type NoteEvent } from "#src/notation/types.ts";
import { type MidiNote } from "#src/tools/clip/helpers/clip-results.ts";
import { buildClipContext } from "#src/tools/clip/update/helpers/notes/note-transforms.ts";
import { newCallScale } from "#src/tools/shared/schema/scale/call-scale.ts";
import {
  type ClipTransformInputs,
  resolveClipTransform,
} from "../../helpers/clip-transform.ts";

// Mock applyTransforms so we can (a) detect whether the guard let the transform
// run and (b) capture the ClipContext the helper builds (clipDuration /
// arrangementStart), which is otherwise internal to buildCreateClipContext.
vi.mock(
  import("#src/notation/transform/transform-evaluator.ts"),
  async (importOriginal) => ({
    ...(await importOriginal()),
    applyTransforms: vi.fn(() => ({
      changed: new Set<NoteEvent>(),
      original: new Map<NoteEvent, NoteEvent>(),
      roots: new Map(),
      matched: new Set<NoteEvent>(),
      selected: true,
      failed: false,
      deleted: [60, 61, 62].map((pitch) => ({
        pitch,
        start_time: 0,
        duration: 1,
        velocity: 100,
        probability: 1,
      })),
    })),
  }),
);

import { applyTransforms } from "#src/notation/transform/transform-evaluator.ts";

/**
 * Build ClipTransformInputs whose guard operands are all "transform runs"
 * (transform present, MIDI, non-empty notes) unless overridden.
 * @param overrides - Fields to override on the default inputs
 * @returns Complete ClipTransformInputs for resolveClipTransform
 */
function makeInputs(
  overrides: Partial<ClipTransformInputs> = {},
): ClipTransformInputs {
  const notes: MidiNote[] = [
    { pitch: 60, start_time: 0, duration: 1, velocity: 100 },
  ];

  return {
    notes,
    clipLength: 4,
    droppedDuplicates: 0,
    transformString: "velocity = 100",
    isAudio: false,
    endBeats: null,
    startBeats: null,
    timeSigNumerator: 4,
    timeSigDenominator: 4,
    scaleMask: undefined,
    ...overrides,
  };
}

/**
 * Read the ClipContext passed to the (mocked) applyTransforms on its first call.
 * @returns The captured clip context, or undefined if not called
 */
function capturedContext() {
  return vi.mocked(applyTransforms).mock.calls[0]?.[4];
}

describe("resolveClipTransform", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(applyTransforms).mockReturnValue({
      changed: new Set<NoteEvent>(),
      original: new Map<NoteEvent, NoteEvent>(),
      roots: new Map(),
      matched: new Set<NoteEvent>(),
      selected: true,
      failed: false,
      deleted: [60, 61, 62].map((pitch) => ({
        pitch,
        start_time: 0,
        duration: 1,
        velocity: 100,
        probability: 1,
      })),
    });
  });

  describe("early-return guard", () => {
    /**
     * Resolve inputs the guard should turn away, and check it did.
     * @param overrides - The operand this case makes fail the guard
     * @returns What resolveClipTransform handed back
     */
    function expectTransformSkipped(overrides: Partial<ClipTransformInputs>) {
      const inputs = makeInputs(overrides);

      const result = resolveClipTransform(inputs, 0, 1, null);

      expect(result.transformCounts).toStrictEqual({});
      // The early return hands back the exact shared array, not a sorted clone.
      expect(result.notes).toBe(inputs.notes);
      expect(applyTransforms).not.toHaveBeenCalled();

      return result;
    }

    it("returns the shared notes/length unchanged when there is no transform", () => {
      const result = expectTransformSkipped({ transformString: null });

      expect(result.clipLength).toBe(4);
    });

    it("skips the transform for audio clips", () => {
      expectTransformSkipped({ isAudio: true });
    });

    it("skips the transform when there are no notes", () => {
      expectTransformSkipped({ notes: [] });
    });

    it("runs the transform when transform present, MIDI, and notes non-empty", () => {
      const inputs = makeInputs();

      const result = resolveClipTransform(inputs, 0, 1, null);

      expect(applyTransforms).toHaveBeenCalledOnce();
      expect(result.transformCounts).toStrictEqual({
        transformed: 0,
        deletedNotes: 3,
      });
      // A fresh sorted clone is returned, not the shared input array.
      expect(result.notes).not.toBe(inputs.notes);
      // Nothing to say about the notes, so nothing goes on the entry.
      expect(result.details).toStrictEqual([]);
    });
  });

  describe("clip context beat-scaling (buildCreateClipContext)", () => {
    it("scales clipDuration by timeSigDenominator/4", () => {
      // 8/4 denominator => beatScale 2; clipLength 4 => clipDuration 8.
      const inputs = makeInputs({ timeSigDenominator: 8, clipLength: 4 });

      resolveClipTransform(inputs, 0, 1, null);

      expect(capturedContext()?.clipDuration).toBe(8);
    });

    it("scales arrangementStart by the beatScale when provided", () => {
      // beatScale 2; arrangementStartBeats 16 => arrangementStart 32.
      const inputs = makeInputs({ timeSigDenominator: 8 });

      resolveClipTransform(inputs, 0, 1, 16);

      expect(capturedContext()?.arrangementStart).toBe(32);
    });

    it("leaves arrangementStart undefined for session clips (null start)", () => {
      const inputs = makeInputs({ timeSigDenominator: 8 });

      resolveClipTransform(inputs, 0, 1, null);

      expect(capturedContext()?.arrangementStart).toBeUndefined();
    });

    it("gives the start marker and end in note time", () => {
      // `start: "5|1"`, `length: "1bar"`, at 4/8: the clip's notes run from
      // beat 16 to 20, doubled to musical beats.
      const inputs = makeInputs({
        timeSigDenominator: 8,
        startBeats: 16,
        clipLength: 20,
      });

      resolveClipTransform(inputs, 0, 1, null);

      expect(capturedContext()?.startMarker).toBe(32);
      expect(capturedContext()?.clipEnd).toBe(40);
    });

    it("puts the start marker at 0 when no start was given", () => {
      resolveClipTransform(makeInputs(), 0, 1, null);

      expect(capturedContext()?.startMarker).toBe(0);
    });

    it("makes clip.duration the region length, not its end", () => {
      // `start: "5|1"`, `length: "1bar"` in 4/4: 4 beats, not 20.
      const inputs = makeInputs({ startBeats: 16, clipLength: 20 });

      resolveClipTransform(inputs, 0, 1, null);

      expect(capturedContext()?.clipDuration).toBe(4);
    });

    it("agrees with update-clip's context for the same offset-region clip", () => {
      const inputs = makeInputs({
        timeSigDenominator: 8,
        startBeats: 16,
        clipLength: 20,
      });

      resolveClipTransform(inputs, 0, 1, null);

      // The clip create would make: region 16-20, non-looping.
      const liveClip = {
        getProperty: (prop: string) =>
          ({
            is_midi_clip: 1,
            is_arrangement_clip: 0,
            looping: 0,
            length: 4,
            start_marker: 16,
            end_marker: 20,
          })[prop] ?? 0,
      };
      const updated = buildClipContext(
        liveClip as unknown as LiveAPI,
        0,
        1,
        4,
        8,
        newCallScale(),
      );

      expect(capturedContext()).toStrictEqual(updated);
    });
  });
});
