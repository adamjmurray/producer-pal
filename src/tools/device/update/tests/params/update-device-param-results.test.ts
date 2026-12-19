// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  type RegisteredMockObject,
  children,
  expectParamRefused,
  livePath,
  noParamLanded,
  registerContinuousParam,
  registerDeviceWithParams,
  registerDrumRackPadChain,
  registerMockObject,
  registerSimplerDevice,
  registerVariationRack,
  updateDevice,
} from "../update-device-test-helpers.ts";
import { capturedWarnings } from "#src/shared/max/v8-warning-capture.ts";

/**
 * Register a Simpler at t0/d0 with a kick sample already loaded.
 * @returns The Simpler and its sample mocks
 */
function registerSimplerWithSample(): {
  simpler: RegisteredMockObject;
  sample: RegisteredMockObject;
} {
  const simpler = registerSimplerDevice();
  const sample = registerMockObject("kick-sample", {
    type: "Sample",
    properties: { file_path: "/Library/kick.aif", gain: 0.5 },
  });

  simpler.properties.sample = children("kick-sample");

  return { simpler, sample };
}

// Glue Compressor's Attack: seven reachable values across a range that looks
// continuous, so a request between steps lands on one of them.
const ATTACK_STEPS = [0.01, 0.1, 0.3, 1, 3, 10, 30];

/**
 * Register a device at t0/d0 holding one param with a coarse value ladder.
 * @returns The param mock
 */
function registerLadderParam(): RegisteredMockObject {
  registerDeviceWithParams("attack");

  return registerMockObject("attack", {
    properties: {
      name: "Attack",
      original_name: "Attack",
      is_quantized: 0,
      value: 0,
      min: 0,
      max: 1,
    },
    methods: {
      str_for_value: (v: unknown) => {
        const index = Math.min(
          ATTACK_STEPS.length - 1,
          Math.floor(Number(v) * ATTACK_STEPS.length),
        );

        return `${ATTACK_STEPS[index]} ms`;
      },
    },
  });
}

describe("updateDevice - written param values", () => {
  it("reports the step the requested value snapped to", () => {
    registerLadderParam();

    const result = updateDevice({
      id: "dev1",
      params: [{ name: "Attack", value: "12 ms" }],
    });

    // 12 ms is not reachable — the response says where it landed instead.
    expect(result).toStrictEqual({
      id: "dev1",
      path: "t0/d0",
      params: [{ id: "attack", name: "Attack", value: 10 }],
    });
  });

  it("names a path-prefixed param by the path it was addressed with", () => {
    registerDrumRackPadChain(["pad-dev"]);
    registerMockObject("pad-dev", {
      type: "Device",
      properties: { parameters: children("pad-vol") },
    });
    registerContinuousParam("pad-vol", { name: "Volume" });

    const result = updateDevice({
      path: "t0/d0",
      params: [{ name: "pC1/d0/Volume", value: "50" }],
    });

    expect(result).toStrictEqual({
      id: "drum-rack",
      path: "t0/d0",
      params: [{ id: "pad-vol", name: "pC1/d0/Volume" }],
    });
  });

  // A list that came back a name short is one the caller has to diff against
  // its own request to read, so every entry it sent comes back.
  it("reports the param that named nothing beside the ones that landed", () => {
    registerLadderParam();

    const result = updateDevice({
      id: "dev1",
      params: [
        { name: "Nope", value: "1" },
        { name: "Attack", value: "12 ms" },
      ],
    });

    expect(result).toStrictEqual({
      id: "dev1",
      path: "t0/d0",
      params: [
        { name: "Nope", ok: false, detail: "not found on t0/d0 (id dev1)" },
        { id: "attack", name: "Attack", value: 10 },
      ],
    });
  });

  // The entry sits in the rack's result, but the lookup happened on the pad's
  // own device, so "this device" would name the wrong one.
  it("names the device a path-prefixed miss was looked up on", () => {
    registerDrumRackPadChain(["pad-dev"]);
    registerMockObject("pad-dev", {
      path: `${livePath.track(0).device(0)} chains 0 devices 0`,
      type: "Device",
      properties: { parameters: children() },
    });

    expect(
      noParamLanded(() =>
        updateDevice({
          path: "t0/d0",
          params: [{ name: "pC1/d0/Cutoff", value: "50" }],
        }),
      ),
    ).toBe(
      'no param landed — "pC1/d0/Cutoff": not found on t0/d0/c0/d0 (id pad-dev)',
    );

    // Named exactly as it arrived, spacing and all: that is what the caller has
    // to match the error on.
    expect(
      noParamLanded(() =>
        updateDevice({
          path: "t0/d0",
          params: [{ name: "pC1/d0/ Cutoff", value: "50" }],
        }),
      ),
    ).toBe(
      'no param landed — "pC1/d0/ Cutoff": not found on t0/d0/c0/d0 (id pad-dev)',
    );
  });

  it("states a reason every param shares once", () => {
    registerLadderParam();

    const message = noParamLanded(() =>
      updateDevice({
        id: "dev1",
        params: [
          { name: "Nope", value: "1" },
          { name: "Also nope", value: "2" },
        ],
      }),
    );

    expect(message).toBe(
      "no param landed — all 2: not found on t0/d0 (id dev1)",
    );
  });

  it("reports where an out-of-range value landed, not the one asked for", () => {
    registerLadderParam();

    const result = updateDevice({
      id: "dev1",
      params: [{ name: "Attack", value: "5000 ms" }],
    });

    // The ladder tops out at 30 ms, and that is what the entry says — plus why
    // that isn't the value the call asked for.
    expect(result).toStrictEqual({
      id: "dev1",
      path: "t0/d0",
      params: [
        {
          id: "attack",
          name: "Attack",
          value: 30,
          detail:
            "only goes from 0.01 ms to 30 ms, so 5000 was set to the nearest valid value",
        },
      ],
    });
  });

  it("reports no value for a write Live ignored, and says so", () => {
    const param = registerLadderParam();

    // Live drops a value it doesn't like without saying so, leaving the old
    // one in place. An entry only ever reports a value that landed.
    param.set.mockImplementation(() => undefined);

    expectParamRefused(
      () =>
        updateDevice({
          id: "dev1",
          params: [{ name: "Attack", value: "12 ms" }],
        }),
      "Attack",
      "was not changed",
    );
  });

  it("reads params back after a macro variation recall overwrites them", () => {
    const macro = registerContinuousParam("macro-1", { name: "Macro 1" });

    registerVariationRack(macro);

    const result = updateDevice({
      id: "rack",
      params: [{ name: "Macro 1", value: "50" }],
      macroVariation: "load",
      macroVariationIndex: 0,
    });

    // 50 is what the write landed; 90 is what the same call left behind, and
    // the entry says the value isn't the one that was sent.
    expect(result).toStrictEqual({
      id: "rack",
      path: "t0/d0",
      params: [
        {
          id: "macro-1",
          name: "Macro 1",
          value: 90,
          detail: "value read back as shown, not as sent",
        },
      ],
    });
  });

  it("reports the value a pseudo-param reads back, not the one written", () => {
    const { simpler, sample } = registerSimplerWithSample();

    // The device reports the file it resolved to, not the string it was
    // handed: an entry echoing the written value would not match.
    simpler.call.mockImplementation((method: string) => {
      if (method === "replace_sample") {
        sample.properties.file_path = "/Library/Samples/snare.wav";
      }
    });

    const result = updateDevice({
      id: "simpler-1",
      params: [{ name: "sample", value: "/snare.wav" }],
    });

    // A pseudo-param is a device property, so it has no id of its own.
    expect(result).toStrictEqual({
      id: "simpler-1",
      path: "t0/d0",
      params: [{ name: "sample", value: "/Library/Samples/snare.wav" }],
    });
  });

  it("reads a pseudo-param back after a later write in the call changes it", () => {
    const { simpler, sample } = registerSimplerWithSample();

    sample.set.mockImplementation((property: string, value: unknown) => {
      sample.properties[property] = value;
    });
    // A loaded sample brings its own gain, so the gainDb write above it is
    // gone by the time the call returns.
    simpler.call.mockImplementation((method: string, path: unknown) => {
      if (method === "replace_sample") {
        sample.properties.gain = 1;
        sample.properties.file_path = path;
      }
    });

    const result = updateDevice({
      id: "simpler-1",
      params: [
        { name: "gainDb", value: "-6" },
        { name: "sample", value: "/snare.wav" },
      ],
    });

    // -6 is what the gainDb write landed; 24 dB is what the same call left.
    expect(result).toStrictEqual({
      id: "simpler-1",
      path: "t0/d0",
      params: [
        { name: "gainDb", value: 24 },
        { name: "sample", value: "/snare.wav" },
      ],
    });
  });

  it("reports a pseudo-param value the device refused in the error", () => {
    registerSimplerDevice();

    // Nothing was written, so the error carries the reason rather than what
    // `retrigger` reads as.
    expect(
      noParamLanded(() =>
        updateDevice({
          id: "simpler-1",
          params: [{ name: "retrigger", value: "sometimes" }],
        }),
      ),
    ).toBe(
      'no param landed — "retrigger": "sometimes" is not a valid retrigger (expected true/false)',
    );
    expect(capturedWarnings()).toStrictEqual([]);
  });

  it("reports a reason when a pseudo-param write leaves nothing to read", () => {
    const simpler = registerSimplerDevice();

    // An absolute path naming no file: Live takes `replace_sample` and loads
    // nothing, so the write reports success and the device stays empty.
    const message = noParamLanded(() =>
      updateDevice({
        id: "simpler-1",
        params: [{ name: "sample", value: "/nowhere/missing.wav" }],
      }),
    );

    expect(simpler.call).toHaveBeenCalledWith(
      "replace_sample",
      "/nowhere/missing.wav",
    );
    // read-device omits an empty Simpler's `sample` too, so without this the
    // caller would have nothing anywhere that says it never landed.
    expect(message).toBe(
      'no param landed — "sample": written, but no value reads back',
    );
  });

  it("fails the earlier sample when the last one leaves nothing to read", () => {
    registerSimplerDevice();

    const message = noParamLanded(() =>
      updateDevice({
        id: "simpler-1",
        params: [
          { name: "sample", value: "/nowhere/first.wav" },
          { name: "Sample", value: "/nowhere/missing.wav" },
        ],
      }),
    );

    expect(message).toBe(
      'no param landed — "sample": not written: "Sample" was meant to replace it, but failed; "sample": written, but no value reads back',
    );
  });

  it("reports a reason when a sample write leaves the old sample loaded", () => {
    registerSimplerWithSample();

    // An absolute path naming no file: Live takes `replace_sample`, loads
    // nothing, and leaves the sample that was already there.
    // Reporting the old path as the value would read as a write that landed —
    // the caller would have to diff it against what it sent to notice.
    expect(
      noParamLanded(() =>
        updateDevice({
          id: "simpler-1",
          params: [{ name: "sample", value: "/nowhere/missing.wav" }],
        }),
      ),
    ).toBe(
      'no param landed — "sample": not loaded — check the path; "/Library/kick.aif" is still there',
    );
  });

  it("reports a sample reloaded from its own path as a value, not a failure", () => {
    registerSimplerWithSample();

    // Reloading the loaded sample leaves the path where it was, so only the
    // value the call asked for tells this apart from a write that never landed.
    const result = updateDevice({
      id: "simpler-1",
      params: [{ name: "sample", value: "/Library/kick.aif" }],
    });

    expect(result).toStrictEqual({
      id: "simpler-1",
      path: "t0/d0",
      params: [{ name: "sample", value: "/Library/kick.aif" }],
    });
  });

  // Each of these reloads the sample in Live on Windows and leaves file_path as
  // it was. Max reads a share back as `server:/share/…`.
  const DRIVE = "C:/Samples/kick.aif";
  const SHARE = "nas:/Audio/kick.aif";
  const SHARE_READ = String.raw`\\nas\Audio\kick.aif`;

  it.each([
    ["backslashes", DRIVE, String.raw`C:\Samples\kick.aif`],
    ["mixed slashes", DRIVE, String.raw`C:\Samples/kick.aif`],
    ["a '..' folder", DRIVE, String.raw`C:\Samples\x\..\kick.aif`],
    ["a '.' folder", DRIVE, String.raw`C:\Samples\.\kick.aif`],
    ["a doubled separator", DRIVE, String.raw`C:\Samples\\kick.aif`],
    ["a doubled slash", DRIVE, "C:/Samples//kick.aif"],
    ["a network share", SHARE, String.raw`\\nas\Audio\kick.aif`],
    ["a share in slashes", SHARE, "//nas/Audio/kick.aif"],
    ["a '..' folder on a share", SHARE, String.raw`\\nas\Audio\x\..\kick.aif`],
  ])(
    "reports a Windows sample reloaded with %s as a value",
    (_label, held, value) => {
      const { sample } = registerSimplerWithSample();

      sample.properties.file_path = held;

      expect(
        updateDevice({
          id: "simpler-1",
          params: [{ name: "sample", value }],
        }),
      ).toStrictEqual({
        id: "simpler-1",
        path: "t0/d0",
        params: [
          {
            name: "sample",
            value: held === SHARE ? SHARE_READ : held,
          },
        ],
      });
    },
  );

  it("still refuses a missing Windows path while another sample stays", () => {
    const { sample } = registerSimplerWithSample();

    sample.properties.file_path = "C:/Samples/kick.aif";

    expect(
      noParamLanded(() =>
        updateDevice({
          id: "simpler-1",
          params: [{ name: "sample", value: "C:\\Samples\\missing.aif" }],
        }),
      ),
    ).toBe(
      'no param landed — "sample": not loaded — check the path; "C:/Samples/kick.aif" is still there',
    );
  });

  it.each([
    ["a missing file on a share", "\\\\nas\\Audio\\missing.aif"],
    ["a '..' at the share's root", "\\\\nas\\Audio\\..\\kick.aif"],
    ["another share reached by '..'", "\\\\nas\\Other\\..\\Audio\\kick.aif"],
    ["a trailing separator", "\\\\nas\\Audio\\kick.aif\\"],
  ])("still refuses %s while a share's sample stays", (_label, value) => {
    const { sample } = registerSimplerWithSample();

    sample.properties.file_path = "nas:/Audio/kick.aif";

    expect(
      noParamLanded(() =>
        updateDevice({ id: "simpler-1", params: [{ name: "sample", value }] }),
      ),
    ).toBe(
      'no param landed — "sample": not loaded — check the path; "\\\\nas\\Audio\\kick.aif" is still there',
    );
  });

  it("reports a read-only pseudo-param with the reason in place of a value", () => {
    registerSimplerDevice();

    expect(
      noParamLanded(() =>
        updateDevice({
          id: "simpler-1",
          params: [{ name: "multiSampleMode", value: "true" }],
        }),
      ),
    ).toBe('no param landed — "multiSampleMode": read-only');
  });
});

// A pseudo-param is a device property, so every kind of value a device spec
// checks has its own refusal path. Each one lands in the error.
describe("updateDevice - a pseudo-param value the device refused", () => {
  /**
   * Register a specialized device at t0/d0.
   * @param displayName - The device's class_display_name
   * @param properties - The class-level properties its pseudo-params read
   */
  function registerSpecialized(
    displayName: string,
    properties: Record<string, unknown>,
  ): void {
    registerMockObject("dev1", {
      path: livePath.track(0).device(0),
      type: "Device",
      properties: {
        class_display_name: displayName,
        parameters: children(),
        ...properties,
      },
    });
  }

  it("reports an enum label the device has no option for", () => {
    registerSpecialized("Roar", { routing_mode_index: 0 });

    expectParamRefused(
      () =>
        updateDevice({
          id: "dev1",
          params: [{ name: "routingMode", value: "sideways" }],
        }),
      "routingMode",
      '"sideways" is not a valid routingMode. Options: single, serial,',
    );
  });

  it("reports a boolean it could not read as true or false", () => {
    registerSpecialized("EQ Eight", { global_mode: 0, oversample: 0 });

    expectParamRefused(
      () =>
        updateDevice({
          id: "dev1",
          params: [{ name: "oversample", value: "sometimes" }],
        }),
      "oversample",
      '"sometimes" is not a valid oversample (expected true/false)',
    );
  });

  it("reports an integer outside the range the device takes", () => {
    registerSpecialized("Drift", { pitch_bend_range: 2 });

    expectParamRefused(
      () =>
        updateDevice({
          id: "dev1",
          params: [{ name: "pitchBendRange", value: "13" }],
        }),
      "pitchBendRange",
      'pitchBendRange must be an integer 0-12 (got "13")',
    );
  });
});
