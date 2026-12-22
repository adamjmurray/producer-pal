// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { type NoteEvent } from "#src/notation/types.ts";
import { createNote } from "#src/test/test-data-builders.ts";
import { interpretNotation } from "../../interpreter/barbeat-interpreter.ts";
import { formatNotation } from "../barbeat-serializer.ts";

interface Meter {
  timeSigNumerator?: number;
  timeSigDenominator?: number;
}

function hats(
  count: number,
  offset: (i: number) => number,
  step = 0.25,
): NoteEvent[] {
  return Array.from({ length: count }, (_, i) =>
    createNote({
      pitch: 42,
      start_time: i * step + offset(i),
      duration: 0.25,
      velocity: 80,
    }),
  ) as NoteEvent[];
}

function expectReadBackWithin(
  notes: NoteEvent[],
  tolerance: number,
  meter: Meter = {},
): string {
  const out = formatNotation(notes, { drumMode: true, ...meter });
  const back = interpretNotation(out, meter);

  expect(back).toHaveLength(notes.length);

  for (const [i, n] of notes.entries()) {
    expect(
      Math.abs((back[i] as NoteEvent).start_time - n.start_time),
    ).toBeLessThanOrEqual(tolerance);
  }

  return out;
}

describe("drum repeat shorthand — drift", () => {
  it("does not let small per-note lateness pile up over a long run", () => {
    // Notes 1-31 each 0.0015 late: every gap is within tolerance of the first.
    expectReadBackWithin(
      hats(32, (i) => (i === 0 ? 0 : 0.0015)),
      1e-3,
    );
  });

  it("does not repeat from a first note that is early", () => {
    expectReadBackWithin(
      hats(32, (i) => (i === 0 ? -0.0015 : 0)),
      1e-3,
    );
  });

  it("still uses the repeat form on a clean grid", () => {
    const out = formatNotation(
      hats(32, () => 0),
      { drumMode: true },
    );

    expect(out).toBe("v80 n/16 Gb1 1|1x32");
  });

  it("still uses the repeat form when every note is within tolerance", () => {
    const out = formatNotation(
      hats(16, (i) => (i === 5 ? 0.0004 : 0)),
      { drumMode: true },
    );

    expect(out).toContain("x16");
  });

  it("keeps the repeat form when note 1 is slightly late", () => {
    const out = expectReadBackWithin(
      hats(16, (i) => (i === 1 ? 0.0005 : 0)),
      1e-3,
    );

    expect(out).toContain("x16");
  });

  it("accounts for the omitted step (64 hats at 0.2501 apart)", () => {
    expectReadBackWithin(
      hats(64, () => 0, 0.2501),
      1e-3,
    );
  });

  it("accounts for a rounded step (64 notes 1/7 beat apart)", () => {
    expectReadBackWithin(
      hats(64, () => 0, 1 / 7),
      1e-3,
    );
  });

  it("accounts for a rounded step (64 notes 1/48 beat apart)", () => {
    expectReadBackWithin(
      hats(64, () => 0, 1 / 48),
      1e-3,
    );
  });

  it("keeps the repeat form on clean grids in 6/8 and 7/8", () => {
    for (const meter of [
      { timeSigNumerator: 6, timeSigDenominator: 8 },
      { timeSigNumerator: 7, timeSigDenominator: 8 },
    ]) {
      const out = expectReadBackWithin(
        hats(12, () => 0, 0.5),
        1e-9,
        meter,
      );

      expect(out).toContain("x12");
    }
  });

  it("keeps the repeat form on a triplet step", () => {
    const out = expectReadBackWithin(
      hats(12, () => 0, 1 / 3),
      1e-6,
    );

    expect(out).toContain("x12");
  });

  it("reads back within 1e-3 for many steps and counts", () => {
    for (const step of [0.1, 0.2501, 1 / 7, 1 / 5, 0.3333, 0.4999, 1 / 48]) {
      for (const count of [16, 33, 64, 128]) {
        expectReadBackWithin(
          hats(count, () => 0, step),
          1e-3,
        );
      }
    }
  });
});
