// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  isNegativeInfinity,
  negativeInfinityText,
  parseLabel,
  positiveInfinityKey,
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

describe("positiveInfinityKey", () => {
  it.each([
    ["inf", "inf"],
    ["+Infinity", "inf"],
    ["+ ∞", "inf"],
    ["+∞ dB", "inf db"],
    ["Inf  dB", "inf db"],
    ["∞dB", "inf db"],
    ["+inf : 1", "inf : 1"],
  ])("reads %s as %s", (text, key) => {
    expect(positiveInfinityKey(text)).toBe(key);
  });

  it.each(["-inf", "−∞ dB", "6 dB", "Infinite", "info", "A"])(
    "is null for %s",
    (text) => {
      expect(positiveInfinityKey(text)).toBeNull();
    },
  );
});
