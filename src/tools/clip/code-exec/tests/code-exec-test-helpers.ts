// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type Mock, vi } from "vitest";
import { mockClipNotes } from "#src/test/mocks/mock-clip-notes.ts";
import { type CodeExecutionResult, type CodeNote } from "../code-exec-types.ts";

interface MockClip {
  getProperty: Mock;
  call: Mock;
}

const EMPTY_NOTES = JSON.stringify({ notes: [] });

/**
 * Create a clip mock whose getProperty returns the same value for every
 * property (both `signature_denominator` and `length` in these tests), except
 * the region, which runs from 0 to that value, and `looping`, which is off.
 * @param propertyValue - Value returned by getProperty, and the region's end
 * @param callReturn - Optional value returned by every call() (e.g. notes JSON).
 *   Without it, get_notes_extended answers an empty clip
 * @returns The clip mock
 */
export function createMockClip(
  propertyValue = 4,
  callReturn?: string,
): MockClip {
  return {
    getProperty: vi.fn((prop: string) =>
      prop === "start_marker" || prop === "loop_start" || prop === "looping"
        ? 0
        : propertyValue,
    ),
    call:
      callReturn == null
        ? vi.fn((method: string) =>
            method === "get_notes_extended" ? EMPTY_NOTES : undefined,
          )
        : vi.fn().mockReturnValue(callReturn),
  };
}

/**
 * {@link createMockClip} for a one-bar clip that holds notes, and changes them
 * as Live would.
 * @param notes - Notes the clip starts with
 * @returns The clip mock
 */
export function createClipHolding(notes: object[]): MockClip {
  const { methods } = mockClipNotes(notes);
  const clip = createMockClip();

  clip.call.mockImplementation((method: string, ...args: unknown[]) =>
    methods[method]?.(...args),
  );

  return clip;
}

/**
 * Create a getProperty mock backed by a property lookup table.
 * @param props - Property name to value map
 * @returns A getProperty mock returning props[name]
 */
export function mockGetProperty(props: Record<string, unknown>): Mock {
  return vi.fn((prop: string) => props[prop]);
}

/**
 * Create a CodeNote fixture (camelCase format returned by executeNoteCode).
 * @param pitch - MIDI pitch
 * @param start - Start time in beats
 * @param opts - Optional overrides for duration, velocity, velocityDeviation, probability
 * @returns CodeNote object
 */
export function codeNote(
  pitch: number,
  start = 0,
  opts: Partial<
    Pick<
      CodeNote,
      "duration" | "velocity" | "velocityDeviation" | "probability"
    >
  > = {},
): CodeNote {
  return {
    pitch,
    start,
    duration: opts.duration ?? 1,
    velocity: opts.velocity ?? 100,
    velocityDeviation: opts.velocityDeviation ?? 0,
    probability: opts.probability ?? 1,
  };
}

interface LiveApiNote {
  pitch: number;
  start_time: number;
  duration: number;
  velocity: number;
  velocity_deviation: number;
  probability: number;
}

/**
 * Convert a CodeNote to Live API note format (snake_case for add_new_notes).
 * @param cn - CodeNote to convert
 * @returns Live API note object
 */
export function toLiveApiNote(cn: CodeNote): LiveApiNote {
  return {
    pitch: cn.pitch,
    start_time: cn.start,
    duration: cn.duration,
    velocity: cn.velocity,
    velocity_deviation: cn.velocityDeviation,
    probability: cn.probability,
  };
}

/**
 * Create a successful CodeExecutionResult with the given notes.
 * @param notes - CodeNote array
 * @returns Success result for executeNoteCode mock
 */
export function codeExecSuccess(notes: CodeNote[]): CodeExecutionResult {
  return { success: true, notes };
}

/**
 * Create a failed CodeExecutionResult with the given error.
 * @param error - Error message
 * @returns Failure result for executeNoteCode mock
 */
export function codeExecFailure(error: string): CodeExecutionResult {
  return { success: false, error };
}
