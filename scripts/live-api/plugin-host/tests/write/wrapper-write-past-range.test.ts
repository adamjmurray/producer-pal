// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  type Landed,
  decibels,
  khz,
  pan,
  plainThenPercent,
  writeTo,
} from "./param-rig-test-helpers.ts";

// 0-1 shown as a bare number, like Valhalla Supermassive's Mix in its AU build.
const mix = (v: number): string => v.toFixed(2);

describe("wrapper write of a number past what the param shows", () => {
  const range = { from: "0.00", to: "1.00" };

  it.each([
    { text: "30", number: 30, bare: true, display: "1.00", at: 1 },
    { text: "5", number: 5, bare: true, display: "1.00", at: 1 },
    { text: "-3", number: -3, bare: true, display: "0.00", at: 0 },
  ])(
    "sets $text on plain numbers to the nearest end, naming the range",
    ({ display, at, ...entry }) => {
      const rest: { at?: number } = {};

      expect(writeTo(mix, 0.5, entry, rest)).toStrictEqual({
        ok: true,
        index: 1,
        name: "P",
        value: at,
        display,
        range,
      });
      expect(rest.at).toBe(at);
    },
  );

  it.each([
    { text: "30%", number: 30, display: mix, shows: "0.00 to 1.00" },
    { text: "-6 dB", number: -6, display: mix, shows: "0.00 to 1.00" },
    { text: "0.5 s", number: 500, display: mix, shows: "0.00 to 1.00" },
    { text: "3 st", number: 3, display: mix, shows: "0.00 to 1.00" },
    {
      text: "500 ms",
      number: 500,
      display: (v: number) => (0.1 + v * 3.9).toFixed(1),
      shows: "0.1 to 4.0",
    },
    {
      text: "30%",
      number: 30,
      display: (v: number) => (v === 0 ? "Off" : v.toFixed(3)),
      shows: "0.000 to 1.000",
    },
  ])(
    "refuses $text on plain numbers from $shows, leaving the param as it was",
    ({ text, number, display, shows }) => {
      const rest: { at?: number } = {};

      expect(writeTo(display, 0.5, { text, number }, rest)).toStrictEqual({
        ok: false,
        kind: "nomatch",
        error: `"${text}" is out of range; the param shows plain numbers from ${shows}, with no unit`,
      });
      expect(rest.at).toBe(0.5);
    },
  );

  it("sets a number with a unit that plain numbers reach", () => {
    const whole = (v: number): string => String(Math.round(v * 100));

    expect(writeTo(whole, 0.5, { text: "30%", number: 30 }).display).toBe("30");
    expect(writeTo(mix, 0.5, { text: "1.004 %", number: 1.004 }).display).toBe(
      "1.00",
    );
  });

  it.each(["0.3", "0", "1", "1.004", "-0.004"])(
    "names no range for %s, which the param shows",
    (text) => {
      const landed = writeTo(mix, 0.5, {
        text,
        number: Number(text),
        bare: true,
      });

      expect(landed.ok).toBe(true);
      expect(landed.range).toBeUndefined();
    },
  );

  it("judges how far past an end by that end's own last digit", () => {
    // 0.000 at the bottom, a whole number at the top.
    const wide = (v: number): string => (v === 1 ? "10" : (v * 10).toFixed(3));
    const write = (number: number): Landed =>
      writeTo(wide, 0.5, { text: String(number), number, bare: true });

    expect(write(10.2).display).toBe("10");
    expect(write(10.2).range).toBeUndefined();
    expect(write(11).range).toStrictEqual({ from: "0.000", to: "10" });
  });

  it("counts half the last digit in the unit shown", () => {
    const write = (number: number): Landed =>
      writeTo(khz, 0.5, { text: `${number} Hz`, number });

    expect(write(20000.5).range).toBeUndefined();
    expect(write(20001).range).toBeDefined();
  });

  it.each([
    [
      "a unit",
      (v: number) => `${(v * 100).toFixed(1)} %`,
      ["0.0 %", "100.0 %"],
    ],
    ["falling numbers", (v: number) => (9 - v * 9).toFixed(1), ["9.0", "0.0"]],
    [
      "-inf at the bottom",
      (v: number) => (v === 0 ? " -inf dB" : decibels(v)),
      ["-inf dB", "12.00 dB"],
    ],
    [
      "numbers that fall, then rise",
      (v: number) => Math.abs(v * 20 - 10).toFixed(1),
      ["0.0", "10.0"],
    ],
  ])("names the range of a param showing %s", (_shows, display, [from, to]) => {
    const landed = writeTo(display, 0.6, {
      text: "150",
      number: 150,
      bare: true,
    });

    expect(landed.ok).toBe(true);
    expect(landed.range).toStrictEqual({ from, to });
  });

  // 0.0 to 10.0 with a word past the numbers: at the top, the bottom, or both.
  // The last sample before the top word shows 9.9.
  const tenths = (v: number): string => (v * 10).toFixed(1);
  const toMax = (v: number): string => (v > 0.9999 ? "Max" : tenths(v));
  const fromOff = (v: number): string => (v < 0.0001 ? "Off" : tenths(v));
  const offToMax = (v: number): string => (v < 0.0001 ? "Off" : toMax(v));

  it.each([
    { ends: toMax, text: "30", lands: "10.0", words: ["Max"] },
    { ends: toMax, text: "-5", lands: "0.0", words: ["Max"] },
    { ends: fromOff, text: "30", lands: "10.0", words: ["Off"] },
    { ends: fromOff, text: "-5", lands: "0.0", words: ["Off"] },
    { ends: offToMax, text: "30", lands: "10.0", words: ["Off", "Max"] },
  ])(
    "sets $text to $lands on a param that also shows $words, naming both",
    ({ ends, text, lands, words }) => {
      const landed = writeTo(ends, 0.5, {
        text,
        number: Number(text),
        bare: true,
      });

      expect(landed.display).toBe(lands);
      expect(landed.range).toStrictEqual({ from: "0.0", to: "10.0", words });
    },
  );

  it("names the range past the end away from -inf, whatever it holds there", () => {
    // Falls, and shows its lowest number for a while before -inf.
    const landed = writeTo(
      (v) => (v === 1 ? "-inf dB" : `${Math.max(6 - v * 100, -60)} dB`),
      0.5,
      { text: "30", number: 30, bare: true },
    );

    expect(landed.display).toBe("6 dB");
    expect(landed.range).toStrictEqual({ from: "6 dB", to: "-inf dB" });
  });

  it("names -inf as the end of a level that falls to it and rises again", () => {
    const landed = writeTo(
      (v) =>
        Math.abs(v - 0.5) > 0.499
          ? "-inf dB"
          : `${(-Math.abs(v - 0.5) * 100).toFixed(1)} dB`,
      0.5,
      { text: "30", number: 30, bare: true },
    );

    expect(landed.display).toBe("0.0 dB");
    expect(landed.range).toStrictEqual({ from: "-inf dB", to: "0.0 dB" });
  });

  it("names no range within half a digit of the number beside a word", () => {
    const landed = writeTo(toMax, 0.5, {
      text: "10.04",
      number: 10.04,
      bare: true,
    });

    expect(landed.display).toBe("10.0");
    expect(landed.range).toBeUndefined();
  });

  it.each([
    { ends: toMax, text: "30%", number: 30 },
    { ends: toMax, text: "12 dB", number: 12 },
    { ends: toMax, text: "-30%", number: -30 },
    { ends: fromOff, text: "-30%", number: -30 },
    { ends: fromOff, text: "30%", number: 30 },
  ])(
    "refuses $text on plain numbers beside a word",
    ({ ends, text, number }) => {
      const rest: { at?: number } = {};

      expect(writeTo(ends, 0.5, { text, number }, rest)).toStrictEqual({
        ok: false,
        kind: "nomatch",
        error: `"${text}" is out of range; the param shows plain numbers from 0.0 to 10.0, with no unit`,
      });
      expect(rest.at).toBe(0.5);
    },
  );

  it("names no range for a level between -inf and the lowest number", () => {
    const landed = writeTo(
      (v) => (v === 0 ? "-inf dB" : `${(v * 66 - 60).toFixed(1)} dB`),
      0.5,
      { text: "-80 dB", number: -80 },
    );

    expect(landed.display).toBe("-60.0 dB");
    expect(landed.range).toBeUndefined();
  });

  // The number a display starts with isn't its place on one scale.
  it.each([
    [
      "note fractions",
      (v: number) => `1/${2 ** (5 - Math.round(v * 4))}`,
      0.25,
      "1/32",
    ],
    ["a pan", pan, 0, "1L"],
    ["a pan", pan, 80, "50L"],
    [
      "a mix with a side",
      (v: number) =>
        `${Math.round(Math.abs(v - 0.5) * 100)} % ${v < 0.5 ? "Dry" : "Wet"}`,
      80,
      "50 % Dry",
    ],
    ["ratios", (v: number) => `1 : ${(1 + v * 19).toFixed(1)}`, 100, "1 : 1.0"],
    ["plain numbers, then percent", plainThenPercent, 150, "100 %"],
  ])("names no range on %s", (_shows, display, number, lands) => {
    const landed = writeTo(display, 0.3, {
      text: String(number),
      number,
      bare: true,
    });

    expect(landed.display).toBe(lands);
    expect(landed.range).toBeUndefined();
  });

  it("names the range of numbers that turn to thousands", () => {
    const landed = writeTo(
      (v) => (v < 0.5 ? (v * 2000).toFixed(0) : `${(v * 2).toFixed(2)}k`),
      0.1,
      { text: "9000", number: 9000, bare: true },
    );

    expect(landed.range).toStrictEqual({ from: "0", to: "2.00k" });
  });

  // The distance from a huge number to either end rounds to the same float.
  const HUGE = ["1e15", "1e16", "1e21", "99999999999999999999"];
  const hz = (v: number): string => `${(20 + v * 19980).toFixed(0)} Hz`;

  it.each([
    ["rises", mix, "1.00", "0.00"],
    ["rises in a unit", hz, "20000 Hz", "20 Hz"],
    ["falls", (v: number) => mix(1 - v), "1.00", "0.00"],
    [
      "rises, then falls",
      (v: number) => mix(1 - Math.abs(2 * v - 1)),
      "1.00",
      "0.00",
    ],
    [
      "rises to a word",
      (v: number) => (v === 1 ? "Max" : mix(v)),
      "1.00",
      "0.00",
    ],
    [
      "falls to a word",
      (v: number) => (v === 1 ? "Min" : mix(1 - v)),
      "1.00",
      "0.00",
    ],
  ])(
    "sets a huge number to the right end of a param that %s",
    (_how, display, top, bottom) => {
      const land = (text: string): string | undefined =>
        writeTo(display, 0.4, { text, number: Number(text), bare: true })
          .display;

      expect(HUGE.map(land)).toStrictEqual(HUGE.map(() => top));
      expect(HUGE.map((text) => land(`-${text}`))).toStrictEqual(
        HUGE.map(() => bottom),
      );
    },
  );

  it("still refuses a number on a param that shows none", () => {
    const rest: { at?: number } = {};
    const landed = writeTo(
      (v) => (v < 0.5 ? "Warm" : "Bright"),
      0.2,
      { text: "150", number: 150, bare: true },
      rest,
    );

    expect(landed).toStrictEqual({
      ok: false,
      kind: "nomatch",
      error: 'nothing displays as "150"; it shows values like Warm, Bright',
    });
    expect(rest.at).toBe(0.2);
  });
});
