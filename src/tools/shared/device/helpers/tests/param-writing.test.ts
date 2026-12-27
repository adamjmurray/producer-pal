// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  mockNonExistentObjects,
  type RegisteredMockObject,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  isParamEnabled,
  setParamAndReadBack,
  setParamValueAndVerify,
} from "../param-writing.ts";
import { newTargetNotes } from "#src/tools/shared/helpers/target-notes.ts";
import "#src/live-api-adapter/live-api-extensions.ts";
import { capturedWarnings } from "#src/shared/max/v8-warning-capture.ts";

const paramPath = `${livePath.track(0).device(0)} parameters 0`;

/**
 * Register a device parameter at track 0 / device 0 / parameter 0
 * @param properties - Properties to register (omit is_enabled to leave it unreported)
 * @returns The registered parameter
 */
function registerParam(
  properties: Record<string, unknown> = {},
): RegisteredMockObject {
  return registerMockObject("param-1", {
    path: paramPath,
    type: "DeviceParameter",
    properties: { name: "Volume", ...properties },
  });
}

/**
 * Point a fresh LiveAPI at the registered parameter
 * @returns The parameter object
 */
function paramApi(): LiveAPI {
  return LiveAPI.from(paramPath);
}

describe("isParamEnabled", () => {
  it("is true when Live reports the parameter as enabled", () => {
    registerParam({ is_enabled: 1 });

    expect(isParamEnabled(paramApi())).toBe(true);
  });

  it("is false when Live reports the parameter as disabled", () => {
    registerParam({ is_enabled: 0 });

    expect(isParamEnabled(paramApi())).toBe(false);
  });

  it("is true when the object doesn't report is_enabled at all", () => {
    registerParam();

    expect(isParamEnabled(paramApi())).toBe(true);
  });
});

describe("setParamAndReadBack", () => {
  it("writes the value and reads it back when the parameter is enabled", () => {
    const param = registerParam({ is_enabled: 1, display_value: -6 });
    const notes = newTargetNotes();

    expect(
      setParamAndReadBack(
        paramApi(),
        "display_value",
        -6,
        "gainDb",
        Math.round,
        notes,
      ),
    ).toBe(-6);
    expect(param.set).toHaveBeenCalledWith("display_value", -6);
    expect(notes.said).toStrictEqual([]);
  });

  it("refuses the write on the entry when the parameter is disabled", () => {
    const param = registerParam({ is_enabled: 0 });
    const notes = newTargetNotes();

    expect(
      setParamAndReadBack(paramApi(), "value", 0.5, "pan", Math.round, notes),
    ).toBeUndefined();
    expect(param.set).not.toHaveBeenCalled();
    expect(notes).toStrictEqual({
      said: [
        "pan is disabled and was not changed — a rack macro is mapped to it. Set that macro instead, or unmap it in Live.",
      ],
      refused: ["pan"],
      unlanded: [],
    });
    expect(capturedWarnings()).toStrictEqual([]);
  });

  it("refuses the write on the entry when the parameter isn't there", () => {
    const notes = newTargetNotes();

    // A MIDI chain's mixer has no volume object.
    mockNonExistentObjects();
    expect(
      setParamAndReadBack(
        paramApi(),
        "display_value",
        -6,
        "gainDb",
        Math.round,
        notes,
      ),
    ).toBeUndefined();
    expect(notes).toStrictEqual({
      said: [
        "gainDb was not changed — there is no such control here. A MIDI Effect Rack chain has no gain or pan.",
      ],
      refused: ["gainDb"],
      unlanded: [],
    });
    expect(capturedWarnings()).toStrictEqual([]);
  });
});

describe("setParamValueAndVerify", () => {
  /**
   * Register a parameter whose label is the raw value rounded to two decimals,
   * so a write that lands and one that doesn't produce different labels.
   * @returns The registered parameter
   */
  function registerLabeledParam(): RegisteredMockObject {
    return registerMockObject("param-1", {
      path: paramPath,
      type: "DeviceParameter",
      properties: { name: "Drive", value: 0.5 },
      methods: { str_for_value: (v: unknown) => Number(v).toFixed(2) },
    });
  }

  it("gives no reason when the value lands", () => {
    const param = registerLabeledParam();

    const refused = setParamValueAndVerify(paramApi(), 0.8);

    expect(refused).toBeNull();
    expect(param.set).toHaveBeenCalledWith("value", 0.8);
    expect(capturedWarnings()).toHaveLength(0);
  });

  it("says the write was ignored, without warning", () => {
    // Live drops a value outside the parameter's range without saying so.
    const param = registerLabeledParam();

    param.set.mockImplementation(() => undefined);

    const refused = setParamValueAndVerify(paramApi(), 99);

    expect(refused).toBe(
      'was not changed — it still reads "0.50". Live ignores a value outside the parameter\'s range.',
    );
    expect(capturedWarnings()).toHaveLength(0);
  });

  // The next two guard the mock registry's default str_for_value, which has to
  // discriminate in both directions. A constant makes every write look like it
  // landed; an unrounded value makes every fractional write look ignored,
  // because the mock stores what Live stores and that is never what we wrote.
  it("takes a fractional write, without a str_for_value fixture", () => {
    registerParam({ value: 0.5 });

    const refused = setParamValueAndVerify(paramApi(), 0.1);

    expect(refused).toBeNull();
  });

  it("reports an ignored write, without a str_for_value fixture", () => {
    const param = registerParam({ value: 0.5 });

    param.set.mockImplementation(() => undefined);

    const refused = setParamValueAndVerify(paramApi(), 99);

    expect(refused).toBe(
      'was not changed — it still reads "0.5". Live ignores a value outside the parameter\'s range.',
    );
  });

  it("compares labels, because the raw value read back is never the one we wrote", () => {
    // Live rounds to six significant digits and keeps a 32-bit float, so 0.1
    // reads back as 0.10000000149011612. Comparing raw values would warn on
    // every fractional write.
    const param = registerLabeledParam();

    const refused = setParamValueAndVerify(paramApi(), 0.1);

    expect(param.properties.value).not.toBe(0.1);
    expect(refused).toBeNull();
  });

  // Measured on Live 12.4.3 at a real display boundary on a track's volume.
  // Predicting the stored value with Math.fround lands on the far side of the
  // boundary and warns about a write that went in exactly as asked.
  it("takes a write that lands right on a display boundary", () => {
    registerMockObject("param-1", {
      path: paramPath,
      type: "DeviceParameter",
      properties: { name: "Volume", value: 0.5 },
      methods: {
        str_for_value: (v: unknown) =>
          Number(v) < 0.7000125 ? "-6.0 dB" : "-5.999 dB",
      },
    });

    const refused = setParamValueAndVerify(paramApi(), 0.7000124999999999);

    expect(refused).toBeNull();
  });
});
