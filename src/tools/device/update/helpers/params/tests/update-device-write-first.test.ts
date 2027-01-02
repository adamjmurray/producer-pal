// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Writing a Simpler's `voices` makes Live undo a param written just before it,
// so it is written ahead of the rest. Results keep the order sent.

import { beforeEach, describe, expect, it } from "vitest";
import {
  type RegisteredMockObject,
  children,
  mockNonExistentObjects,
  paramsOf,
  updateDevice,
} from "#src/tools/device/update/tests/update-device-test-helpers.ts";
import {
  type RegisteredDevice,
  copyOnto,
  entryFor,
  registerCopyDevice,
} from "./copy-params-test-helpers.ts";

/**
 * Register a Simpler with no sample, holding a Volume and a Pan.
 * @param id - The device's id
 * @param values - What it reads as
 * @param values.voices - Its voice count
 * @param values.param - The value of both params
 * @param values.retrigger - Its retrigger, 0 or 1
 * @returns The device and its param mocks
 */
function registerSimpler(
  id: string,
  { voices = 6, param = 0.5, retrigger = 0 } = {},
): RegisteredDevice {
  const simpler = registerCopyDevice(id, {
    className: "OriginalSimpler",
    displayName: "Simpler",
    slot: Number(id) - 101,
    params: [
      { name: "Volume", value: param },
      { name: "Pan", value: param },
    ],
    extra: { multi_sample_mode: 0, sample: children(), voices, retrigger },
  });

  // Settings read back at the end of the call.
  simpler.device.set.mockImplementation((property: string, value: unknown) => {
    simpler.device.properties[property] = value;
  });

  return simpler;
}

/**
 * Every write to a device and its params, in the order made.
 * @param registered - The device
 * @returns `voices=8` for a device property, `Volume=0.2` for a param
 */
function writesTo({ device, params }: RegisteredDevice): string[] {
  return [device, ...params]
    .flatMap((mock) =>
      mock.set.mock.calls.map(([property, value], index) => ({
        at: mock.set.mock.invocationCallOrder[index] as number,
        write: `${property === "value" ? String(mock.properties.name) : String(property)}=${String(value)}`,
      })),
    )
    .toSorted((a, b) => a.at - b.at)
    .map(({ write }) => write);
}

describe("updateDevice - params written ahead of the rest", () => {
  let simpler: RegisteredDevice;

  beforeEach(() => {
    mockNonExistentObjects();
    simpler = registerSimpler("101");
  });

  it("writes voices first and answers in the order sent", () => {
    const result = updateDevice({
      id: "101",
      params: [
        { name: "Volume", value: "0.2" },
        { name: "retrigger", value: "true" },
        { name: "Voices", value: "8" },
        { name: "Pan", value: "0.3" },
      ],
    });

    expect(writesTo(simpler)).toStrictEqual([
      "voices=8",
      "Volume=0.2",
      "retrigger=1",
      "Pan=0.3",
    ]);
    expect(paramsOf(result)).toStrictEqual([
      { id: "101-p0", name: "Volume" },
      { name: "retrigger", value: true },
      { name: "voices", value: 8 },
      { id: "101-p1", name: "Pan" },
    ]);
  });

  it("writes voices by itself", () => {
    const result = updateDevice({
      id: "101",
      params: [{ name: "voices", value: "8" }],
    });

    expect(writesTo(simpler)).toStrictEqual(["voices=8"]);
    expect(paramsOf(result)).toStrictEqual([{ name: "voices", value: 8 }]);
  });

  it("keeps a refused voices in its place and writes the rest", () => {
    const result = updateDevice({
      id: "101",
      params: [
        { name: "Volume", value: "0.2" },
        { name: "voices", value: "9" },
      ],
    });

    expect(writesTo(simpler)).toStrictEqual(["Volume=0.2"]);
    expect(paramsOf(result)).toStrictEqual([
      { id: "101-p0", name: "Volume" },
      { name: "voices", ok: false, detail: expect.any(String) },
    ]);
  });

  it("writes only the last voices, ahead of the rest", () => {
    const result = updateDevice({
      id: "101",
      params: [
        { name: "voices", value: "4" },
        { name: "Volume", value: "0.2" },
        { name: "VOICES", value: "8" },
      ],
    });

    expect(writesTo(simpler)).toStrictEqual(["voices=8", "Volume=0.2"]);
    expect(paramsOf(result)).toStrictEqual([
      { name: "voices", detail: 'named again as "VOICES" later in this call' },
      { id: "101-p0", name: "Volume" },
      { name: "voices", value: 8 },
    ]);
  });

  it("fails an earlier voices when the last one is refused", () => {
    const result = updateDevice({
      id: "101",
      params: [
        { name: "voices", value: "4" },
        { name: "Volume", value: "0.2" },
        { name: "VOICES", value: "9" },
      ],
    });

    expect(writesTo(simpler)).toStrictEqual(["Volume=0.2"]);
    expect(paramsOf(result)[0]).toStrictEqual({
      name: "voices",
      ok: false,
      detail: 'not written: "VOICES" was meant to replace it, but failed',
    });
  });

  it("keeps the order sent on a device whose settings needn't go first", () => {
    const eq = registerCopyDevice("102", {
      className: "Eq8Device",
      displayName: "EQ Eight",
      slot: 1,
      params: [
        { name: "Volume", value: 0.5 },
        { name: "voices", value: 0.5 },
      ],
      extra: { oversample: 0 },
    });

    updateDevice({
      id: "102",
      params: [
        { name: "Volume", value: "0.2" },
        { name: "oversample", value: "true" },
        { name: "voices", value: "0.3" },
      ],
    });

    expect(writesTo(eq)).toStrictEqual([
      "Volume=0.2",
      "oversample=1",
      "voices=0.3",
    ]);
  });
});

describe("updateDevice - copyParamsFrom beside a param that goes first", () => {
  let target: RegisteredDevice;

  beforeEach(() => {
    mockNonExistentObjects();
    registerSimpler("101", { voices: 12, param: 0.75, retrigger: 1 });
    target = registerSimpler("102");
  });

  it("copies the settings ahead of the params", () => {
    copyOnto("102");

    expect(writesTo(target)).toStrictEqual([
      "retrigger=1",
      "voices=12",
      "Volume=0.75",
      "Pan=0.75",
    ]);
  });

  it("writes a named voices before the copy, which leaves it alone", () => {
    const result = copyOnto("102", {
      params: [
        { name: "Pan", value: "0.2" },
        { name: "voices", value: "8" },
      ],
    });

    expect(writesTo(target)).toStrictEqual([
      "voices=8",
      "retrigger=1",
      "Volume=0.75",
      "Pan=0.75",
      "Pan=0.2",
    ]);
    expect(result).toStrictEqual(
      entryFor("102", {
        copied: { params: 2, settings: ["retrigger"] },
        params: [
          { id: "102-p1", name: "Pan" },
          { name: "voices", value: 8 },
        ],
      }),
    );
  });

  it("copies voices when the named one was refused", () => {
    const result = copyOnto("102", {
      params: [{ name: "voices", value: "9" }],
    });

    expect(writesTo(target)).toStrictEqual([
      "retrigger=1",
      "voices=12",
      "Volume=0.75",
      "Pan=0.75",
    ]);
    expect(result).toStrictEqual(
      entryFor("102", {
        copied: { params: 2, settings: ["retrigger", "voices"] },
        params: [
          {
            name: "voices",
            ok: false,
            detail: expect.any(String),
          },
        ],
      }),
    );
  });

  it("says voices landed when the copy then throws", () => {
    const [volume] = target.params as [RegisteredMockObject];

    volume.get.mockImplementation(() => {
      throw new Error("Live said no");
    });

    const result = copyOnto("102", {
      params: [{ name: "voices", value: "8" }],
    });

    expect(writesTo(target)[0]).toBe("voices=8");
    expect(result).toStrictEqual(
      entryFor("102", { detail: expect.stringContaining("params") }),
    );
  });
});
