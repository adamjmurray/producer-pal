// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Live accepts `replace_sample` for a path it can't load, and may drop the
// sample the Simpler held. These cover what the entry says for each read-back.

import { describe, expect, it } from "vitest";
import {
  type RegisteredMockObject,
  children,
  noParamLanded,
  registerMockObject,
  registerSimplerDevice,
  updateDevice,
} from "#src/tools/device/update/tests/update-device-test-helpers.ts";

const KICK = "C:/Samples/kick.aif";
const SNARE = String.raw`C:\Samples\snare.aif`;
const LOST = `not loaded — check the path; the Simpler lost "${KICK}" and is now empty`;

/**
 * Register a Simpler at t0/d0 whose sample path reads back a fixed value after
 * any `replace_sample`.
 * @param held - The path it reads before the write
 * @param after - The path it reads after
 * @returns The Simpler mock
 */
function registerSimplerReading(
  held: string,
  after: string,
): RegisteredMockObject {
  const simpler = registerSimplerDevice();
  const sample = registerMockObject("held-sample", {
    type: "Sample",
    properties: { file_path: held, gain: 0.5 },
  });

  simpler.properties.sample = children("held-sample");
  simpler.call.mockImplementation((method: string) => {
    if (method === "replace_sample") {
      sample.properties.file_path = after;
    }
  });

  return simpler;
}

/**
 * Write a sample to the Simpler.
 * @param value - The path to write
 * @returns The update's result
 */
function writeSample(value: string): unknown {
  return updateDevice({ id: "simpler-1", params: [{ name: "sample", value }] });
}

/**
 * The result of a call whose one entry is a `sample` that landed somewhere.
 * @param entry - The entry, without its name
 * @returns The expected result
 */
function sampleResult(entry: Record<string, unknown>): unknown {
  return {
    id: "simpler-1",
    path: "t0/d0",
    params: [{ name: "sample", ...entry }],
  };
}

describe("updateDevice - a sample write Live can't load", () => {
  it("refuses a path above the drive's root before the write", () => {
    const simpler = registerSimplerReading(KICK, "C:/");
    const path = String.raw`C:\..\Samples\kick.aif`;

    expect(noParamLanded(() => writeSample(path))).toBe(
      `no param landed — "sample": 'sample' path climbs above its root (got "${path}")`,
    );
    expect(simpler.call).not.toHaveBeenCalledWith(
      "replace_sample",
      expect.anything(),
    );
  });

  // The sample is gone, so the call changed Live: an entry, never a throw.
  it.each([
    ["a bare drive", "C:/"],
    ["a bare root", "/"],
    ["nothing", ""],
  ])("says the Simpler lost its sample when it reads %s", (_label, after) => {
    registerSimplerReading(KICK, after);

    expect(writeSample(SNARE)).toStrictEqual(
      sampleResult({ value: null, detail: LOST }),
    );
  });

  it("says so when reloading the held path loses it", () => {
    registerSimplerReading(KICK, "C:/");

    expect(writeSample(KICK)).toStrictEqual(
      sampleResult({ value: null, detail: LOST }),
    );
  });

  it("fails when a Simpler that held nothing reads a bare root", () => {
    registerSimplerReading("", "C:/");

    expect(noParamLanded(() => writeSample(SNARE))).toBe(
      'no param landed — "sample": written, but no value reads back',
    );
  });

  it("says the old sample is still there for a path below the loaded file", () => {
    registerSimplerReading("/a/kick.aif", "/a/kick.aif");

    expect(noParamLanded(() => writeSample("/a/kick.aif/snare.aif"))).toBe(
      'no param landed — "sample": not loaded — check the path; "/a/kick.aif" is still there',
    );
  });

  it.each([
    ["a resolved folder", "D:/Real/snare.aif", SNARE],
    [
      "another file name (a reverse, or a link)",
      "C:/Reverse/snare R.aif",
      SNARE,
    ],
    ["another case", "C:/samples/SNARE.aif", SNARE],
    ["a mapped drive", "Z:/snare.aif", String.raw`Z:\snare.aif`],
  ])("reports a plain value for %s", (_label, after, value) => {
    registerSimplerReading(KICK, after);

    expect(writeSample(value)).toStrictEqual(sampleResult({ value: after }));
  });

  it("reports a plain value for the held path sent with spaces around it", () => {
    registerSimplerReading(KICK, KICK);

    expect(writeSample(`  ${KICK} `)).toStrictEqual(
      sampleResult({ value: KICK }),
    );
  });
});
