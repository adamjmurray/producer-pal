// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// A ratio, "4:1", on a param that shows ratios to 1, and on ones that don't.

import { describe, expect, it } from "vitest";
import {
  type Landed,
  loadParamRig,
  writeTo,
} from "../param-rig-test-helpers.ts";

/**
 * 1 to 20, to 1, with two decimals.
 * @param toOne - What follows the number
 * @returns The param's display at a value
 */
const ratio =
  (toOne: string) =>
  (v: number): string =>
    `${(1 + v * 19).toFixed(2)}${toOne}`;

// An expander that turns into a compressor: 1:4 up to 1:1, then up to 4:1.
const bothWays = (v: number): string =>
  v < 0.5 ? `1:${(4 - v * 6).toFixed(2)}` : `${(v * 6 - 2).toFixed(2)}:1`;

const START = 0.3;

describe("wrapper write of a ratio", () => {
  it.each([
    ["4:1", "4.00"],
    ["4.00:1", "4.00"],
    ["1.5 : 1", "1.50"],
    ["+4:1", "4.00"],
    ["+ 4 : 1.0", "4.00"],
    ["10:1", "10.00"],
  ])("lands %s on it, however the plug-in spells ratios", (text, number) => {
    for (const toOne of [":1", " : 1", ": 1", ":1.0"]) {
      const landed = writeTo(ratio(toOne), START, { text });

      expect(landed).toStrictEqual(
        expect.objectContaining({ ok: true, display: `${number}${toOne}` }),
      );
      expect(landed.range).toBeUndefined();
    }
  });

  it("lands on a display with fewer decimals", () => {
    const landed = writeTo((v) => `${Math.round(1 + v * 19)}:1`, START, {
      text: "4.00:1",
    });

    expect(landed.display).toBe("4:1");
  });

  it("lands on the nearest ratio a stepped param shows", () => {
    const steps = ["1:1", "2:1", "4:1", "8:1"];
    const landed = writeTo(
      (v) => steps[Math.min(3, Math.floor(v * 4))] as string,
      START,
      { text: "4.5:1" },
    );

    expect(landed.display).toBe("4:1");
  });

  it("lands on the end for a ratio past it", () => {
    expect(writeTo(ratio(":1"), START, { text: "30:1" }).display).toBe(
      "20.00:1",
    );
  });

  it("finds one below an end that shows inf:1", () => {
    const landed = writeTo((v) => (v === 1 ? "inf:1" : ratio(":1")(v)), START, {
      text: "19.95:1",
    });

    expect(landed.display).toBe("19.95:1");
  });

  it.each(["1:1", "2.5:1"])("doesn't take an inverse ratio for %s", (text) => {
    const landed = writeTo(bothWays, START, { text });

    expect(Number.parseFloat(landed.display ?? "")).toBe(
      Number.parseFloat(text),
    );
    expect(landed.display).toMatch(/:1$/);
  });

  it.each([
    ["Hz", (v: number) => `${(1 + v * 99).toFixed(1)} Hz`],
    ["plain numbers", (v: number) => (1 + v * 19).toFixed(2)],
    ["note fractions", (v: number) => (v < 0.5 ? "4/1" : "1/4")],
    ["inverse ratios", (v: number) => `1:${(1 + v * 9.01).toFixed(2)}`],
    // Several samples read 1:1, which is a ratio to 1 too.
    ["1:1.0 to 1:4.0", (v: number) => `1:${(1 + v * 3).toFixed(1)}`],
    ["1:1 to 1:10", (v: number) => `1:${Math.round(1 + v * 9)}`],
  ])("is refused on a param showing %s, left as it was", (_, display) => {
    const rest: { at?: number } = {};

    expect(writeTo(display, START, { text: "4:1" }, rest)).toStrictEqual({
      ok: false,
      kind: "nomatch",
      error: expect.stringMatching(
        /^nothing displays as "4:1"; it shows values like /,
      ) as unknown,
    });
    expect(rest.at).toBe(START);
  });

  it.each(["1:4", "-4:1", "4:2", "4:1:1", ":1"])(
    "refuses %s on a ratio param",
    (text) => {
      expect(writeTo(ratio(":1"), START, { text }).kind).toBe("nomatch");
    },
  );

  // 1.00:1 to 19.00:1, then "Limit".
  const limited = (v: number): string =>
    v > 0.95 ? "Limit" : `${(1 + (v / 0.95) * 18).toFixed(2)}:1`;

  it.each([
    ["4:1", "1:1 to 20:1", ratio(":1"), "4.00:1", undefined],
    ["30:1", "1:1 to 20:1", ratio(":1"), "20.00:1", true],
    ["18.95:1", "19:1, then Limit", limited, "18.95:1", undefined],
    ["19:1", "19:1, then Limit", limited, "19.00:1", undefined],
    ["50:1", "19:1, then Limit", limited, "19.00:1", true],
    ["4:1", "1:4 to 4:1", bothWays, "4.00:1", undefined],
    ["1:1", "1:4 to 4:1", bothWays, "1.00:1", undefined],
    ["0.5:1", "1:4 to 4:1", bothWays, "1.00:1", true],
    ["9:1", "1:4 to 4:1", bothWays, "4.00:1", true],
  ])("finds %s for an envelope on %s", (text, _, display, shown, outside) => {
    const { rig, current } = loadParamRig(display, START);
    // Through JSON, as a reply goes: the result is from another realm.
    const { values } = JSON.parse(
      rig.run(
        `JSON.stringify(findValues({ index: 1, values: [{ text: "${text}" }] }))`,
      ) as string,
    ) as { values: Array<Landed & { outside?: true }> };

    expect(values).toStrictEqual([
      {
        value: expect.any(Number) as unknown,
        display: shown,
        ...(outside && { outside }),
      },
    ]);
    expect(current()).toBe(START);
  });
});
