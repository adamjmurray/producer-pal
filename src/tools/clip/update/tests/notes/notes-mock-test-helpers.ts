// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type Mock, vi } from "vitest";
import { mockClipNotes } from "#src/test/mocks/mock-clip-notes.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";

/**
 * Build a raw note as returned by the Live API (with the extra props that are
 * stripped before re-add).
 * @param pitch - MIDI pitch
 * @param startTime - Note start in Ableton beats
 * @param noteId - Live note id
 * @returns The raw note object
 */
export function rawNote(pitch: number, startTime: number, noteId: number) {
  return {
    note_id: noteId,
    pitch,
    start_time: startTime,
    duration: 1,
    velocity: 100,
    mute: 0,
    probability: 1,
    velocity_deviation: 0,
    release_velocity: 64,
  };
}

const REGION_END_PROPS = new Set(["length", "end_marker", "loop_end"]);

/**
 * A mock clip's getProperty: the region runs from 0 to `length`; everything
 * else reads 0.
 * @param length - Clip length in beats
 * @returns The getProperty implementation
 */
export function clipRegionProperty(length = 4): (prop: string) => number {
  return (prop) => (REGION_END_PROPS.has(prop) ? length : 0);
}

/**
 * Build a mock clip that holds notes. Read the outcome with `notesHeldBy`.
 * @param existingNotes - Notes the clip starts with
 * @param length - Clip length in beats
 * @returns The mock clip
 */
export function makeNotesMockClip(
  existingNotes: object[],
  length = 4,
): {
  getProperty: Mock;
  call: Mock<(method: string, ...args: unknown[]) => unknown>;
} {
  const { methods } = mockClipNotes(existingNotes);

  return {
    getProperty: vi.fn(clipRegionProperty(length)),
    call: vi.fn(
      (method: string, ...args: unknown[]) => methods[method]?.(...args) ?? {},
    ),
  };
}

/**
 * Register a Live Set in a scale rooted at C, so a transform can read its
 * pitch classes.
 * @param intervals - Scale intervals above the root
 */
export function registerScaledLiveSet(intervals: number[]): void {
  registerMockObject("live_set", {
    path: "live_set",
    type: "Song",
    properties: { scale_mode: 1, root_note: 0, scale_intervals: intervals },
  });
}

export interface HeldNote {
  pitch: number;
  start_time: number;
  duration: number;
  velocity: number;
  mute: number;
  probability: number;
  velocity_deviation: number;
  release_velocity: number;
}

export const held = (
  pitch: number,
  start_time: number,
  overrides: Partial<HeldNote> = {},
): HeldNote => ({
  pitch,
  start_time,
  duration: 1,
  velocity: 100,
  mute: 0,
  probability: 1,
  velocity_deviation: 0,
  release_velocity: 64,
  ...overrides,
});

/**
 * {@link makeNotesMockClip} as the LiveAPI object of clip 123.
 * @param existing - Notes the clip starts with
 * @returns The clip
 */
export function liveClip(existing: HeldNote[]): LiveAPI {
  return {
    id: "123",
    ...makeNotesMockClip(existing),
  } as unknown as LiveAPI;
}
