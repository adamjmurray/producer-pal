// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Plug-ins that show a negative number with a sign other than a plain hyphen
// right before the digits.

import { describe, expect, it } from "vitest";
import { decibels, loadParamRig, writeTo } from "../param-rig-test-helpers.ts";

const SPELLINGS = [
  ["a Unicode minus", "\u2212"],
  ["a spaced hyphen", "- "],
  ["a spaced Unicode minus", "\u2212 "],
  ["an en dash", "\u2013"],
] as const;

/**
 * -60 to 12 dB, one decimal, with its own minus sign.
 * @param sign - What the plug-in puts before a negative number
 * @returns The param's display at a value
 */
const signed =
  (sign: string) =>
  (v: number): string => {
    const db = v * 72 - 60;

    return `${db < 0 ? sign : ""}${Math.abs(db).toFixed(1)} dB`;
  };

const near = (wanted: number): object => expect.closeTo(wanted, 1) as object;

describe.each(SPELLINGS)("wrapper write on a param with %s", (_, sign) => {
  const display = signed(sign);
  // Where the param sits at -6 dB.
  const at = near(0.75);

  it.each([
    { text: "-6 dB", number: -6 },
    { text: "-6", number: -6, bare: true },
    { text: "\u22126 dB", number: -6 },
  ])("lands $text on -6", (entry) => {
    expect(writeTo(display, 0.2, entry)).toStrictEqual(
      expect.objectContaining({
        ok: true,
        display: `${sign}6.0 dB`,
        value: at,
      }),
    );
  });

  it("lands a number between two samples", () => {
    const landed = writeTo(display, 0.2, { text: "-6.4 dB", number: -6.4 });

    expect(landed.display).toBe(`${sign}6.4 dB`);
    expect(landed.range).toBeUndefined();
  });

  it("gives the whole range for a number past it", () => {
    const range = { from: `${sign}60.0 dB`, to: "12.0 dB" };

    expect(
      writeTo(display, 0.5, { text: "-90 dB", number: -90 }),
    ).toStrictEqual(
      expect.objectContaining({ display: range.from, value: 0, range }),
    );
    expect(writeTo(display, 0.5, { text: "20 dB", number: 20 })).toStrictEqual(
      expect.objectContaining({ display: range.to, value: 1, range }),
    );
  });

  it("counts a number within half the last digit of an end as that end", () => {
    const landed = writeTo(display, 0.5, { text: "-60.04 dB", number: -60.04 });

    expect(landed.display).toBe(`${sign}60.0 dB`);
    expect(landed.range).toBeUndefined();
  });

  it("counts a number further than that as past the end", () => {
    const landed = writeTo(display, 0.5, { text: "-60.3 dB", number: -60.3 });

    expect(landed.display).toBe(`${sign}60.0 dB`);
    expect(landed.range).toStrictEqual({
      from: `${sign}60.0 dB`,
      to: "12.0 dB",
    });
  });

  it("takes the lowest number for -inf", () => {
    const landed = writeTo(display, 0.5, { text: "-inf dB", number: -70 });

    expect(landed.display).toBe(`${sign}60.0 dB`);
    expect(landed.floor).toBe(true);
  });

  it("finds a number before an infinite end written the same way", () => {
    const landed = writeTo(
      (v) => (v === 0 ? `${sign}\u221E dB` : display(v)),
      0.5,
      { text: "-80 dB", number: -80 },
    );

    expect(landed.display).toBe(`${sign}60.0 dB`);
    expect(landed.range).toBeUndefined();
  });

  it("refuses another unit by the one shown", () => {
    const landed = writeTo(
      (v) => `${sign}${(60 - v * 50).toFixed(1)} dB`,
      0.5,
      { text: "-6 ms", number: -6 },
    );

    expect(landed.error).toBe("wrong unit: the param shows dB, not ms");
  });
});

describe("wrapper reading a sign", () => {
  it("lands on a plus with a space after it", () => {
    const landed = writeTo(
      (v) => `${v < 0.5 ? "- " : "+ "}${Math.abs(v * 24 - 12).toFixed(2)} dB`,
      0.2,
      { text: "4.4 dB", number: 4.4 },
    );

    expect(landed.display).toBe("+ 4.40 dB");
  });

  it("reads a Unicode minus asked of a param showing a hyphen", () => {
    const landed = writeTo(decibels, 0.2, { text: "\u22126.00 dB" });

    expect(landed.display).toBe("-6.00 dB");
  });

  it.each(["\u2212", "\u2013"])(
    "matches a number in brackets with %s",
    (sign) => {
      const landed = writeTo(
        (v) => (v < 0.5 ? "Band 1" : `Band 2 [${sign}17.9 dB]`),
        0.2,
        { text: "-17.9 dB", number: -17.9 },
      );

      expect(landed.display).toBe(`Band 2 [${sign}17.9 dB]`);
    },
  );

  const read = (display: string): unknown =>
    JSON.parse(
      loadParamRig(decibels, 0.5).rig.run(
        `JSON.stringify(displayNumber(${JSON.stringify(display)}))`,
      ) as string,
    );

  it.each([
    "-",
    "--",
    "\u2212",
    "\u2013",
    "- dB",
    "\u2212 dB",
    "--6",
    "- -6",
    "\u2013\u20136",
    "A-B",
    "A - 6",
    "Osc 1 - Saw",
    "Osc \u2212 1",
    "-Saw 2",
  ])("reads no number from %s", (display) => {
    expect(read(display)).toBeNull();
  });

  it.each([
    ["1 - 2", 1],
    ["1-2", 1],
    ["1 \u2013 2", 1],
    ["1\u22122", 1],
    ["  \u2212.5", -0.5],
    ["+ 3 st", 3],
    ["\u221220 \u00B5s", -0.02],
  ])("reads the number that starts %s", (display, number) => {
    expect(read(display)).toBe(number);
  });
});
