// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { soundingPitches } from "../sounding-pitches.ts";

const NOTES = JSON.stringify([
  { p: 60, t: 0, d: 1 },
  { p: 67, t: 8, d: 1 },
  { p: 69, t: 10, d: 1 },
  { p: 72, t: 16, d: 1 },
]);

describe("soundingPitches", () => {
  it("gives every pitch when the read names no span", () => {
    expect(soundingPitches({ notes: NOTES })).toStrictEqual([60, 67, 69, 72]);
  });

  it("leaves out notes outside the span that plays, its end included", () => {
    expect(soundingPitches({ notes: NOTES, plays: "3|1-5|1" })).toStrictEqual([
      67, 69,
    ]);
  });

  it("gives nothing for a span it can't read", () => {
    expect(soundingPitches({ notes: NOTES, plays: "?" })).toStrictEqual([]);
  });

  it("is null when the clip has no readable notes", () => {
    expect(soundingPitches({})).toBeNull();
  });
});
