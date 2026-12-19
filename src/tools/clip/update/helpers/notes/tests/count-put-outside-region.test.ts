// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { type NoteEvent } from "#src/notation/types.ts";
import { countPutOutsideRegion } from "../note-transforms.ts";

/**
 * A written note.
 * @param pitch - MIDI pitch
 * @param start - Start in beats
 * @returns The note
 */
function note(pitch: number, start: number): NoteEvent {
  return { pitch, start_time: start, duration: 1, velocity: 100 } as NoteEvent;
}

describe("countPutOutsideRegion", () => {
  const region = [{ from: 0, to: 4 }];

  it("counts the notes a write put outside the region", () => {
    expect(
      countPutOutsideRegion(region, [note(60, 1), note(62, 5)], [], []),
    ).toBe(1);
  });

  it("leaves out a muted note, which was never meant to play", () => {
    const muted = note(64, 6);

    expect(
      countPutOutsideRegion(region, [note(60, 1), muted], [muted], []),
    ).toBe(0);
  });

  it("leaves out a note that was outside before and written back as it was", () => {
    expect(
      countPutOutsideRegion(
        region,
        [note(62, 5)],
        [],
        [{ pitch: 62, start_time: 5 }],
      ),
    ).toBe(0);
  });
});
