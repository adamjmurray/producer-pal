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
  registerDeviceWithParams("gain-param");

  return registerMockObject("gain-param", {
    properties: {
      name: "Gain",
      original_name: "Gain",
      is_quantized: 0,
      value: 0.5,
      min: 0,
      max: 1,
    },
    methods: {
      str_for_value: (v: unknown) => {
        const raw = falling ? 1 - Number(v) : Number(v);

        return showInfinity && raw < 0.05
          ? "-inf dB"
          : `${(floor + raw * (6 - floor)).toFixed(1)} ${unit}`;
      },
    },
  });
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
});
