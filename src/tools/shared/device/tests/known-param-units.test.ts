// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// The units recorded for params whose labels are bare numbers, and the text
// helpers that compare a written unit against them.

import { describe, expect, it } from "vitest";
import {
  canonicalUnit,
  knownParamUnit,
  recordedUnitFor,
  splitLeadingNumber,
} from "../known-param-units.ts";

const WIDTH = { minValue: 0.1, maxValue: 2.5 };

describe("recordedUnitFor", () => {
  it("gives the unit recorded for a param whose labels carry none", () => {
    expect(
      recordedUnitFor(null, WIDTH, "Erosion", "Filter Width"),
    ).toStrictEqual({ unit: "octaves", min: 0.1, max: 2.5 });
  });

  it("gives nothing when the param's own labels carry a unit", () => {
    expect(recordedUnitFor("Hz", WIDTH, "Erosion", "Filter Width")).toBeNull();
  });

  it("gives nothing for a param with no range", () => {
    expect(recordedUnitFor(null, null, "Erosion", "Filter Width")).toBeNull();
  });
});

describe("knownParamUnit", () => {
  it("takes a range end that differs by float noise", () => {
    const recorded = { unit: "Hz", min: 16.35, max: 4186 };

    expect(knownParamUnit("Corpus", "Tune", 16.35 + 1e-5, 4186)).toStrictEqual(
      recorded,
    );
    expect(knownParamUnit("Corpus", "Tune", 16.35, 4186 + 1e-3)).toStrictEqual(
      recorded,
    );
  });

  it("drops the unit when a range end has really moved", () => {
    expect(knownParamUnit("Corpus", "Tune", 16.35 + 1e-3, 4186)).toBeNull();
    expect(knownParamUnit("Corpus", "Tune", 16.35, 4186 + 1)).toBeNull();
  });
});

describe("canonicalUnit", () => {
  it("folds seconds onto the milliseconds the parser reads", () => {
    expect(canonicalUnit("s")).toStrictEqual({ canonical: "ms", scale: 1000 });
  });

  it("leaves a spelling the parser does not know as it is", () => {
    expect(canonicalUnit("octaves")).toStrictEqual({
      canonical: "octaves",
      scale: 1,
    });
  });
});

describe("splitLeadingNumber", () => {
  it.each([
    ["1.5 octaves", { value: 1.5, trailing: "octaves" }],
    ["1.5octaves", { value: 1.5, trailing: "octaves" }],
    ["-4 octaves", { value: -4, trailing: "octaves" }],
    ["+2 dB", { value: 2, trailing: "dB" }],
    ["  1.5 octaves  ", { value: 1.5, trailing: "octaves" }],
    ["3", { value: 3, trailing: "" }],
  ])("splits %j", (text, expected) => {
    expect(splitLeadingNumber(text)).toStrictEqual(expected);
  });

  it.each([
    ["no number first", "about 1.5 octaves"],
    ["no number at all", "octaves"],
    ["text over a line break", "1.5 a\nb"],
    ["a number that is not one", "..."],
  ])("gives nothing for %s", (_, text) => {
    expect(splitLeadingNumber(text)).toBeNull();
  });
});
