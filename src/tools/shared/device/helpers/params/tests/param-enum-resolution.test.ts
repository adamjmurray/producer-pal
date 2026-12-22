// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// How a written value finds its option in a quantized param's list, and which
// unit a param's labels carry.

import { describe, expect, it } from "vitest";
import { resolveEnumIndex, unitForLabels } from "../param-label-parsing.ts";

describe("unitForLabels", () => {
  it("takes the unit from a later label when the first is a word", () => {
    expect(unitForLabels("A", "12 dB")).toBe("dB");
  });

  it("is null when no label carries a unit", () => {
    expect(unitForLabels("A", "B")).toBeNull();
  });
});

describe("resolveEnumIndex - an Off/On toggle", () => {
  const toggle = ["Off", "On"];

  it("reads false and true in any case", () => {
    expect(resolveEnumIndex(toggle, "FALSE")).toBe(0);
    expect(resolveEnumIndex(toggle, "TRUE")).toBe(1);
  });

  it("reads the text as written in any case, whatever the value became", () => {
    expect(resolveEnumIndex(toggle, 5, "FALSE")).toBe(0);
    expect(resolveEnumIndex(toggle, 5, "TRUE")).toBe(1);
  });

  it("reads the normalized value in any case, whatever was written", () => {
    expect(resolveEnumIndex(toggle, "FALSE", "nope")).toBe(0);
    expect(resolveEnumIndex(toggle, "TRUE", "yes")).toBe(1);
  });

  it("takes either spelling of the same answer", () => {
    // The text matches nothing; the value is 0 or 1.
    expect(resolveEnumIndex(toggle, 0, "nope")).toBe(0);
    expect(resolveEnumIndex(toggle, 1, "yes")).toBe(1);
  });
});

describe("resolveEnumIndex - a number with a unit", () => {
  it("does not take an option that has no unit for a bare number", () => {
    expect(resolveEnumIndex(["12.0", "24"], "12")).toBe(-1);
  });

  it("does not take the other side of a pan", () => {
    expect(resolveEnumIndex(["C", "50L"], "50R")).toBe(-1);
  });

  it("matches a note by its name, and only that note", () => {
    // "C 3" is the same note once spacing is ignored, so only the unit match
    // can tell " C3" from it.
    expect(resolveEnumIndex([" C3", " D3", "C 3"], "C3")).toBe(0);
    expect(resolveEnumIndex([" C3", " D3", "C 3"], "D3")).toBe(1);
  });

  it("matches across a unit scale despite float rounding", () => {
    // 8.03 kHz reads as 8029.999999999999 Hz.
    expect(resolveEnumIndex(["8.03 kHz", "9 kHz"], "8030 Hz")).toBe(0);
  });
});
