// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  type RegisteredMockObject,
  expectValueSet,
  paramsOf,
  registerDeviceWithParams,
  registerMockObject,
  updateDevice,
} from "../../update-device-test-helpers.ts";

const NO_INFINITY = "no -inf on this param; set to its lowest value";

// A fader-like param over raw 0-1 that reads from `floor` up to 6 in `unit`.
// With `showInfinity` its lowest values read "-inf dB", as Utility's Gain does.
function registerGain(
  floor: number,
  showInfinity: boolean,
  unit = "dB",
  falling = false,
): RegisteredMockObject {
  return registerLabels((v) => {
    const raw = falling ? 1 - v : v;

    return showInfinity && raw < 0.05
      ? "-inf dB"
      : `${(floor + raw * (6 - floor)).toFixed(1)} ${unit}`;
  });
}

// A "Gain" param over raw `min`..`max` that reads `label(raw)`.
function registerLabels(
  label: (raw: number) => string,
  min = 0,
  max = 1,
): RegisteredMockObject {
  registerDeviceWithParams("gain-param");

  return registerMockObject("gain-param", {
    properties: {
      name: "Gain",
      original_name: "Gain",
      is_quantized: 0,
      value: (min + max) / 2,
      min,
      max,
    },
    methods: { str_for_value: (v: unknown) => label(Number(v)) },
  });
}

// A 20·log10 amplitude curve: raw 0 reads "-inf dB", raw 0.000316 reads -70.
function amplitudeLabel(raw: number): string {
  return raw <= 0 ? "-inf dB" : `${(20 * Math.log10(raw)).toFixed(1)} dB`;
}

/**
 * Write a value to the param and read where it landed.
 * @param param - The registered param
 * @param value - The value to write
 * @returns The raw value set and what the entry reported
 */
function write(
  param: RegisteredMockObject,
  value: string,
): { raw: number; entry: object } {
  const result = updateDevice({
    id: "dev1",
    params: [{ name: "Gain", value }],
  });

  return { raw: expectValueSet(param), entry: paramsOf(result)[0] as object };
}

/**
 * Write a value and check it landed on raw 0, the param's -inf end.
 * @param param - The registered param
 * @param value - The value to write
 */
function expectLandsOnInfinity(
  param: RegisteredMockObject,
  value: string,
): void {
  const { raw, entry } = write(param, value);

  expect(raw).toBe(0);
  expect(entry).toStrictEqual({ id: "gain-param", name: "Gain", value: -70 });
}

describe("updateDevice - writing -inf to a native param", () => {
  it.each(["-inf dB", "-inf", "-Inf dB", "-infinity", "-∞ dB", "−inf dB"])(
    "lands %s on the bottom when the param's lowest value reads -inf dB",
    (value) => {
      const param = registerGain(-70, true);
      const { raw, entry } = write(param, value);

      expect(raw).toBeLessThan(0.05);
      expect(entry).toStrictEqual({
        id: "gain-param",
        name: "Gain",
        value: -70,
      });
    },
  );

  it.each(["-inf dB", "-inf"])(
    "lands %s on the minimum when the param's lowest value is a number",
    (value) => {
      const param = registerGain(-36, false);
      const { raw, entry } = write(param, value);

      expect(raw).toBeLessThan(0.002);
      expect(entry).toStrictEqual({
        id: "gain-param",
        name: "Gain",
        value: -36,
        detail: NO_INFINITY,
      });
    },
  );

  it("lands on a minimum below -70 rather than at -70", () => {
    const param = registerGain(-144, false);
    const { raw, entry } = write(param, "-inf dB");

    expect(raw).toBeLessThan(0.002);
    expect(entry).toStrictEqual({
      id: "gain-param",
      name: "Gain",
      value: -144,
      detail: NO_INFINITY,
    });
  });

  it("still refuses -inf in a unit the param doesn't measure", () => {
    registerGain(-36, false);

    expect(() =>
      updateDevice({
        id: "dev1",
        params: [{ name: "Gain", value: "-inf Hz" }],
      }),
    ).toThrow(/no param landed/);
  });

  it.each(["-inf Hz", "-∞ dB", "-infinity dB", "−inf dB"])(
    "refuses %s on a param measured in Hz",
    (value) => {
      registerGain(-36, false, "Hz");

      expect(() =>
        updateDevice({ id: "dev1", params: [{ name: "Gain", value }] }),
      ).toThrow(/no param landed/);
    },
  );

  it("takes -∞ dB on a dB param", () => {
    const param = registerGain(-36, false);

    expect(write(param, "-∞ dB").raw).toBeLessThan(0.002);
  });

  it("finds the lowest end of a param whose display falls as the value rises", () => {
    const param = registerGain(-36, false, "dB", true);
    const { raw, entry } = write(param, "-inf dB");

    expect(raw).toBeGreaterThan(0.998);
    expect(entry).toStrictEqual({
      id: "gain-param",
      name: "Gain",
      value: -36,
      detail: NO_INFINITY,
    });
  });

  it("finds -inf at the top of a param whose display falls as the value rises", () => {
    const param = registerGain(-70, true, "dB", true);
    const { raw, entry } = write(param, "-inf dB");

    expect(raw).toBeGreaterThan(0.95);
    expect(entry).toStrictEqual({
      id: "gain-param",
      name: "Gain",
      value: -70,
    });
  });

  // "-inf dB" parses as -70, so a search for -70 stops on the real -70 dB point
  // of a param whose display goes lower before it reaches -inf.
  it.each(["-inf", "-inf dB", "-∞ dB"])(
    "lands %s on the -inf end of a param that shows numbers below -70 dB",
    (value) => {
      expectLandsOnInfinity(registerGain(-144, true), value);
    },
  );

  it.each(["-inf", "-inf dB", "-∞ dB"])(
    "lands %s on the -inf end of a 20·log10 curve",
    (value) => {
      expectLandsOnInfinity(registerLabels(amplitudeLabel), value);
    },
  );

  it("lands -inf on the bottom of a raw -70..6 param that reads -100 dB above it", () => {
    // Looplet's Volume: raw -70 reads "-inf dB", raw -69 already reads -99 dB.
    const param = registerLabels(
      (raw) =>
        raw <= -70
          ? "-inf dB"
          : `${(-100 + ((raw + 70) / 76) * 106).toFixed(1)} dB`,
      -70,
      6,
    );

    expect(write(param, "-inf").raw).toBe(-70);
  });

  it("lands -inf on the top of a falling param that shows numbers below -70 dB", () => {
    const param = registerGain(-144, true, "dB", true);
    const { raw, entry } = write(param, "-inf dB");

    expect(raw).toBe(1);
    expect(entry).toStrictEqual({ id: "gain-param", name: "Gain", value: -70 });
  });

  it("lands -inf on the exact end when the lowest end is a number", () => {
    const param = registerGain(-144, false);
    const { raw, entry } = write(param, "-inf");

    expect(raw).toBe(0);
    expect(entry).toStrictEqual({
      id: "gain-param",
      name: "Gain",
      value: -144,
      detail: NO_INFINITY,
    });
  });

  it("lands -inf on an end that reads -∞ dB, a word the numbers stop short of", () => {
    const param = registerLabels((raw) =>
      raw < 0.05 ? "-∞ dB" : `${(-60 + raw * 66).toFixed(1)} dB`,
    );
    const { raw, entry } = write(param, "-inf dB");

    expect(raw).toBe(0);
    // The read shows the word, as read-device does.
    expect(entry).toStrictEqual({
      id: "gain-param",
      name: "Gain",
      value: "-∞ dB",
    });
  });

  it("still refuses -inf in a unit the param doesn't measure on a -inf param", () => {
    const param = registerLabels(amplitudeLabel);

    expect(() =>
      updateDevice({
        id: "dev1",
        params: [{ name: "Gain", value: "-inf Hz" }],
      }),
    ).toThrow(/no param landed/);
    expect(param.set).not.toHaveBeenCalled();
  });
});

// Every spelling of a positive inf, with and without "+".
const POSITIVE_DB = ["inf dB", "Inf dB", "∞ dB", "+inf dB", "+Inf dB", "+∞ dB"];
const POSITIVE_BARE = ["inf", "∞", "infinity", "+inf", "+∞", "+infinity"];
// The same with the space before the unit dropped or doubled.
const POSITIVE_DB_SPACING = [
  "infdB",
  "+infdB",
  "INFDB",
  "inf  dB",
  "∞dB",
  "infinitydB",
  "infinity dB",
];
// Words that only start like inf.
const NOT_INFINITY = [
  "info",
  "Infinite",
  "Infinity Reverb",
  "Inf.",
  "inferno",
  "infra",
];

// A param over raw 0-1 whose top reads `top`, below it 1-11 then `suffix`.
function registerTop(top: string, suffix = " dB"): RegisteredMockObject {
  return registerLabels((raw) =>
    raw >= 0.95 ? top : `${(1 + raw * 10).toFixed(1)}${suffix}`,
  );
}

/**
 * Expect a write to be refused as uninterpretable, with nothing written.
 * @param param - The registered param
 * @param value - The value to write
 */
function expectUninterpreted(param: RegisteredMockObject, value: string): void {
  expect(() =>
    updateDevice({ id: "dev1", params: [{ name: "Gain", value }] }),
  ).toThrow(`could not interpret "${value}" as a value`);
  expect(param.set).not.toHaveBeenCalled();
}

describe("updateDevice - writing a positive inf to a native param", () => {
  // Never the -inf stand-in: a write for the top must not land on the bottom.
  it.each([...POSITIVE_DB, ...POSITIVE_BARE, ...POSITIVE_DB_SPACING, "inf:1"])(
    "refuses %s when the param has no inf end",
    (value) => {
      expectUninterpreted(registerGain(-35, true), value);
    },
  );

  // The top reads "inf dB", a word the numbers stop short of, so it is reached
  // by its label or its leading word, in any spelling, "+" or not.
  it.each([...POSITIVE_DB, ...POSITIVE_BARE, ...POSITIVE_DB_SPACING])(
    "lands %s on a top that reads inf dB",
    (value) => {
      const param = registerTop("inf dB");

      expect(write(param, value)).toStrictEqual({
        raw: 1,
        entry: { id: "gain-param", name: "Gain", value: "inf dB" },
      });
    },
  );

  it.each(["+inf dB", "∞ dB", "+∞ dB"])(
    "lands inf dB, +inf dB and inf on a top that reads %s",
    (top) => {
      for (const value of ["inf dB", "+inf dB", "inf"]) {
        expect(write(registerTop(top), value).raw).toBe(1);
      }
    },
  );

  it.each([
    ["inf : 1", " : 1"],
    ["inf s", " s"],
  ])(
    "lands every bare spelling and the full label on a top that reads %s",
    (top, suffix) => {
      for (const value of [...POSITIVE_BARE, top, `+${top}`]) {
        expect(write(registerTop(top, suffix), value).raw).toBe(1);
      }
    },
  );

  // Spacing makes no difference, in the value or the label.
  it.each([
    ["inf : 1", ["inf:1", "inf: 1", "+inf :1", "∞:1"]],
    ["inf:1", ["inf : 1", "+∞ : 1"]],
    ["infinity dB", ["infdB", "inf dB"]],
  ])("lands every spacing on a top that reads %s", (top, values) => {
    for (const value of values) {
      expect(write(registerTop(top), value).raw).toBe(1);
    }
  });

  it.each(["inf dB", "+inf dB", "+∞ dB", "infdB"])(
    "refuses %s on a top that reads inf : 1",
    (value) => {
      expectUninterpreted(registerTop("inf : 1", " : 1"), value);
    },
  );

  // As "-inf Hz" is refused: the label's unit must match too.
  it.each(["inf Hz", "+inf Hz", "+∞ Hz", "infHz", ...NOT_INFINITY])(
    "refuses %s on a top that reads inf dB",
    (value) => {
      expectUninterpreted(registerTop("inf dB"), value);
    },
  );

  it.each(["info", "Infinite", "inferno", "infra"])(
    "refuses every inf spelling on a top that reads %s",
    (top) => {
      for (const value of [...POSITIVE_DB, ...POSITIVE_BARE, "infdB"]) {
        expectUninterpreted(registerTop(top), value);
      }
    },
  );
});
