// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from "vitest";
import {
  clipPlayRegion,
  countPutOutside,
  countStartingOutside,
  noteSlotKey,
  startsOutside,
} from "#src/tools/shared/clip/clip-notes.ts";

/**
 * A clip with these properties.
 * @param props - The clip's region and looping
 * @returns The clip
 */
function clipWith(props: Record<string, number>): LiveAPI {
  return {
    getProperty: vi.fn((name: string) => props[name]),
  } as unknown as LiveAPI;
}

// Playing starts at start_marker, which can sit after the loop's start.
const REGION_PROPS = {
  start_marker: 4,
  loop_start: 2,
  loop_end: 8,
  end_marker: 16,
};

describe("clipPlayRegion", () => {
  it("runs from the start marker to the end marker for a clip that isn't looping", () => {
    expect(
      clipPlayRegion(clipWith({ ...REGION_PROPS, looping: 0 })),
    ).toStrictEqual({ from: 4, to: 16 });
  });

  it("runs from the earlier of the start marker and loop start to loop end when looping", () => {
    expect(
      clipPlayRegion(clipWith({ ...REGION_PROPS, looping: 1 })),
    ).toStrictEqual({ from: 2, to: 8 });
  });

  it("starts at the start marker when it is before the loop start", () => {
    expect(
      clipPlayRegion(
        clipWith({ ...REGION_PROPS, looping: 1, start_marker: 1 }),
      ),
    ).toStrictEqual({ from: 1, to: 8 });
  });
});

describe("startsOutside", () => {
  const region = { from: 4, to: 8 };

  it.each([
    [3.9, true],
    [4, false],
    [7.9, false],
    [8, true],
  ])("a note at %d: outside is %s", (start_time, outside) => {
    expect(startsOutside({ start_time }, region)).toBe(outside);
  });
});

describe("noteSlotKey", () => {
  it("is the pitch and the start, rounded to the nearest thousandth", () => {
    expect(noteSlotKey({ pitch: 60, start_time: 1.5 })).toBe("60@1500");
    expect(noteSlotKey({ pitch: 60, start_time: 1.50004 })).toBe("60@1500");
  });

  it("tells pitches apart", () => {
    expect(noteSlotKey({ pitch: 61, start_time: 1.5 })).not.toBe(
      noteSlotKey({ pitch: 60, start_time: 1.5 }),
    );
  });
});

describe("countStartingOutside", () => {
  it("counts the notes that start outside the clip's region", () => {
    const clip = clipWith({ ...REGION_PROPS, looping: 0 });

    expect(
      countStartingOutside(clip, [
        { start_time: 3 },
        { start_time: 4 },
        { start_time: 15 },
        { start_time: 16 },
      ]),
    ).toBe(2);
  });
});

describe("countPutOutside", () => {
  const region = { from: 0, to: 8 };

  it("leaves out notes that were already outside and written back as they were", () => {
    const before = [{ pitch: 60, start_time: 9 }];
    const written = [
      { pitch: 60, start_time: 9 },
      { pitch: 62, start_time: 10 },
    ];

    expect(countPutOutside(written, region, before)).toBe(1);
  });

  it("counts a note that moved out from a spot inside the region", () => {
    // Same slot to a thousandth, but one starts just inside and one just out.
    const before = [{ pitch: 60, start_time: 7.9999 }];
    const written = [{ pitch: 60, start_time: 8 }];

    expect(countPutOutside(written, region, before)).toBe(1);
  });
});
