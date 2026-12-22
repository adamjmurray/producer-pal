// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { validateAndSanitizeNote } from "./midi-json-note.ts";

// The reason strings are user-facing: interpretMidiJson relays them to the model
// in a WARNING: block, so an empty or wrong one is a silent drop again by
// another name. Pinned here rather than only through the aggregated warning,
// which can't reach every branch (the parser never yields a non-object).
describe("validateAndSanitizeNote() rejection reasons", () => {
  it("rejects a non-object", () => {
    expect(validateAndSanitizeNote(null)).toStrictEqual({
      valid: false,
      reason: "not an object",
    });
    expect(validateAndSanitizeNote(42)).toStrictEqual({
      valid: false,
      reason: "not an object",
    });
  });

  it("rejects a missing or non-numeric pitch/start", () => {
    expect(validateAndSanitizeNote({ start: 0 })).toStrictEqual({
      valid: false,
      reason: "missing or non-numeric p/t",
    });
    // A numeric STRING is not a number: Number.isFinite never coerces, which is
    // what lets hasPitchAndStart drop the redundant typeof check.
    expect(validateAndSanitizeNote({ pitch: "60", start: 0 })).toStrictEqual({
      valid: false,
      reason: "missing or non-numeric p/t",
    });
    expect(
      validateAndSanitizeNote({ pitch: Number.NaN, start: 0 }),
    ).toStrictEqual({ valid: false, reason: "missing or non-numeric p/t" });
  });

  it("rejects a non-finite duration, velocity, or probability", () => {
    expect(
      validateAndSanitizeNote({ pitch: 60, start: 0, duration: Infinity }),
    ).toStrictEqual({ valid: false, reason: "non-finite d, v, or c" });
    expect(
      validateAndSanitizeNote({ pitch: 60, start: 0, velocity: Number.NaN }),
    ).toStrictEqual({ valid: false, reason: "non-finite d, v, or c" });
    expect(
      validateAndSanitizeNote({ pitch: 60, start: 0, probability: Infinity }),
    ).toStrictEqual({ valid: false, reason: "non-finite d, v, or c" });
  });

  it("rejects a zero or negative duration on a real note", () => {
    expect(
      validateAndSanitizeNote({ pitch: 60, start: 0, duration: 0 }),
    ).toStrictEqual({ valid: false, reason: "d must be greater than 0" });
  });

  it("names the pitch when a delete marker is out of range", () => {
    expect(
      validateAndSanitizeNote(
        { pitch: 130, start: 0, velocity: 0 },
        { allowVelocityZero: true },
      ),
    ).toStrictEqual({
      valid: false,
      reason: "delete marker pitch 130 is outside 0-127",
    });
  });

  it("carries no reason when the note is valid", () => {
    const result = validateAndSanitizeNote({ pitch: 60, start: 0 });

    expect(result.valid).toBe(true);
    expect(result).not.toHaveProperty("reason");
  });
});

describe("validateAndSanitizeNote() velocity deviation", () => {
  const deviationOf = (velocityDeviation: number): number | false => {
    const result = validateAndSanitizeNote({
      pitch: 60,
      start: 0,
      duration: 1,
      velocity: 100,
      velocityDeviation,
    });

    return result.valid && result.note.velocityDeviation;
  };

  it("keeps a negative deviation, which is what Live reads back", () => {
    expect(deviationOf(-20)).toBe(-20);
  });

  it("holds it within -127 to 127", () => {
    expect(deviationOf(-200)).toBe(-127);
    expect(deviationOf(200)).toBe(127);
  });
});

describe("validateAndSanitizeNote() clamp records", () => {
  const base = { pitch: 60, start: 0, duration: 1, velocity: 100 };

  const clampedOf = (note: Record<string, unknown>, longKeys = false) => {
    const result = validateAndSanitizeNote(note, { longKeys });

    return result.valid ? result.clamped : "invalid";
  };

  it("records a duration raised to the 0.001 minimum", () => {
    const result = validateAndSanitizeNote({ ...base, duration: 0.0001 });

    expect(result.valid && result.note.duration).toBe(0.001);
    expect(clampedOf({ ...base, duration: 0.0001 })).toStrictEqual([
      "d below 0.001",
    ]);
    expect(clampedOf({ ...base, duration: 0.0001 }, true)).toStrictEqual([
      "duration below 0.001",
    ]);
  });

  it("records a velocity deviation that is not a number as 0", () => {
    const result = validateAndSanitizeNote({
      ...base,
      velocityDeviation: Number.NaN,
    });

    expect(result.valid && result.note.velocityDeviation).toBe(0);
    expect(clampedOf({ ...base, velocityDeviation: "loud" })).toStrictEqual([
      "non-numeric vd set to 0",
    ]);
    expect(
      clampedOf({ ...base, velocityDeviation: "loud" }, true),
    ).toStrictEqual(["non-numeric velocityDeviation set to 0"]);
  });

  it("records a duration or velocity that is not a number as its default", () => {
    const note = { ...base, duration: "2", velocity: "x" };

    expect(clampedOf(note)).toStrictEqual([
      "non-numeric v set to 100",
      "non-numeric d set to 1",
    ]);
    expect(clampedOf(note, true)).toStrictEqual([
      "non-numeric velocity set to 100",
      "non-numeric duration set to 1",
    ]);
  });

  it("does not record a duration change on a delete marker", () => {
    const options = { allowVelocityZero: true };

    for (const duration of [0, -1, 0.0001, "x"]) {
      const result = validateAndSanitizeNote(
        { ...base, velocity: 0, duration },
        options,
      );

      expect(result.valid && result.clamped).toStrictEqual([]);
    }
  });

  it("uses a numeric-string deviation without a record", () => {
    for (const velocityDeviation of ["5", "", true]) {
      expect(clampedOf({ ...base, velocityDeviation })).toStrictEqual([]);
    }
  });

  it("stays quiet for absent values and values in range", () => {
    expect(clampedOf({ pitch: 60, start: 0 })).toStrictEqual([]);
    expect(
      clampedOf({
        pitch: 60,
        start: 0,
        duration: null,
        velocityDeviation: null,
      }),
    ).toStrictEqual([]);
    expect(clampedOf({ ...base, duration: 0.001 })).toStrictEqual([]);
    expect(clampedOf({ ...base, velocityDeviation: 0 })).toStrictEqual([]);
  });
});
