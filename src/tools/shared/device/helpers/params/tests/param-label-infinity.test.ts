// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  isNegativeInfinity,
  negativeInfinityText,
  parseLabel,
  positiveInfinityRests,
} from "../param-label-parsing.ts";

describe("isNegativeInfinity", () => {
  it.each([
    "-inf",
    "-inf dB",
    "-Inf dB",
    " - inf db ",
    "-infinity",
    "-∞ dB",
    "−inf dB",
  ])("is true for %s", (text) => {
    expect(isNegativeInfinity(text)).toBe(true);
  });

  it.each(["inf", "inf dB", "+inf dB", "-6 dB", "-inf Hz", "-inf : 1", "-"])(
    "is false for %s",
    (text) => {
      expect(isNegativeInfinity(text)).toBe(false);
    },
  );

  it("names the spelling parseLabel reads", () => {
    expect(negativeInfinityText("-∞ dB")).toBe("-inf dB");
    expect(negativeInfinityText("−infinity")).toBe("-inf");
    expect(negativeInfinityText("-6 dB")).toBeNull();
  });

  // A param's range is read through parseLabel, where "-inf dB" stands in as
  // -70. Writes to "-inf" go by the range's lowest value instead.
  it("leaves parseLabel's -70 stand-in for a displayed -inf dB alone", () => {
    expect(parseLabel("-inf dB")).toStrictEqual({ value: -70, unit: "dB" });
  });
});

describe("parseLabel on a positive infinity", () => {
  // No number at all: never the -70 stand-in.
  it.each(["inf dB", "Inf dB", "+inf dB", "inf"])(
    "reads %s as no value",
    (text) => {
      expect(parseLabel(text)).toStrictEqual({ value: null, unit: null });
    },
  );
});

describe("positiveInfinityRests", () => {
  it.each([
    ["inf", [""]],
    ["+Infinity", [""]],
    ["+ ∞", [""]],
    ["+∞ dB", ["db"]],
    ["Inf  dB", ["db"]],
    ["∞dB", ["db"]],
    ["+inf : 1", [":1"]],
    ["inf:1", [":1"]],
    ["Inf.", ["."]],
    ["Infinity Reverb", ["reverb"]],
  ])("reads %s as %j", (text, rests) => {
    expect(positiveInfinityRests(text)).toStrictEqual(rests);
  });

  // On its own, a word run into letters is a different word.
  it.each([
    "-inf",
    "−∞ dB",
    "6 dB",
    "Infinite",
    "info",
    "inferno",
    "infra",
    "infdB",
    "A",
  ])("reads nothing in %s", (text) => {
    expect(positiveInfinityRests(text)).toStrictEqual([]);
  });

  it.each([
    ["infdB", ["db"]],
    ["+INFDB", ["db"]],
    ["infinitydB", ["db", "initydb"]],
    ["info", ["o"]],
    ["inf dB", ["db"]],
    ["∞dB", ["db"]],
  ])("reads %s joined as %j", (text, rests) => {
    expect(positiveInfinityRests(text, true)).toStrictEqual(rests);
  });
});
