// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import {
  type DisplayEnvelopePoint,
  type WrittenEnvelopePoint,
} from "#src/notation/barbeat/envelope/envelope-notation.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  mockNonExistentObjects,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  hasDisplayValues,
  rawPointValues,
} from "#src/tools/clip/envelopes/points/display-point-values.ts";

describe("hasDisplayValues", () => {
  it.each([
    ["a display value", [{ time: 0, display: "-6 dB" }], true],
    [
      "a rand() with a display end",
      [{ time: 0, rand: { min: { display: "-6 dB" }, max: 1 } }],
      true,
    ],
    ["a rand() with raw ends", [{ time: 0, rand: { min: 0, max: 1 } }], false],
    ["a raw value", [{ time: 0, value: 0.5 }], false],
    ["no points", [], false],
  ] as Array<[string, unknown[], boolean]>)(
    "is as expected for %s",
    (_label, points, expected) => {
      expect(hasDisplayValues(points as WrittenEnvelopePoint[])).toBe(expected);
    },
  );
});

describe("rawPointValues", () => {
  beforeEach(() => {
    mockNonExistentObjects();
    registerMockObject("track", { path: livePath.track(0), type: "Track" });
  });

  it("hands raw points back as they are, without reading the parameter", () => {
    const points = [{ time: 0, value: 0.5 }] as DisplayEnvelopePoint[];

    expect(
      rawPointValues(
        points,
        { parameter: "volume" },
        { kind: "regular", index: 0 },
      ),
    ).toStrictEqual({ points });
  });

  it("refuses a display value for a parameter it can't read", () => {
    expect(() =>
      rawPointValues(
        [{ time: 0, display: "-6 dB" }] as DisplayEnvelopePoint[],
        { device: "nope", parameter: 0 },
        { kind: "regular", index: 0 },
      ),
    ).toThrow(
      "not written: the parameter can't be read to convert a display value; write raw values",
    );
  });

  // "-inf dB" parses as -70; on a 20·log10 fader that is raw 0.000316, not 0.
  it.each(["-inf dB", "-inf"])(
    "writes (%s) as the fader's -inf end, not its -70 dB point",
    (display) => {
      registerVolume((raw) =>
        raw <= 0 ? "-inf dB" : `${(20 * Math.log10(raw)).toFixed(1)} dB`,
      );

      expect(
        rawPointValues(
          [{ time: 0, display }] as DisplayEnvelopePoint[],
          { parameter: "volume" },
          { kind: "regular", index: 0 },
        ),
      ).toStrictEqual({ points: [{ time: 0, value: 0 }] });
    },
  );

  it("writes (-inf dB) as the lowest end of a fader with no -inf, noted", () => {
    registerVolume((raw) => `${(raw * 150 - 144).toFixed(1)} dB`);

    expect(
      rawPointValues(
        [{ time: 0, display: "-inf dB" }] as DisplayEnvelopePoint[],
        { parameter: "volume" },
        { kind: "regular", index: 0 },
      ),
    ).toStrictEqual({
      points: [{ time: 0, value: 0 }],
      clamped: "past the range, wrote (-inf dB) as -144.0 dB",
    });
  });

  it("writes (+inf dB) as a top that reads inf dB", () => {
    registerVolume((raw) =>
      raw >= 0.95 ? "inf dB" : `${(raw * 42 - 36).toFixed(1)} dB`,
    );

    expect(
      rawPointValues(
        [{ time: 0, display: "+inf dB" }] as DisplayEnvelopePoint[],
        { parameter: "volume" },
        { kind: "regular", index: 0 },
      ),
    ).toStrictEqual({ points: [{ time: 0, value: 1 }] });
  });
});

/**
 * Register track 0's volume over raw 0..1, reading `label(raw)`.
 * @param label - What the fader shows at a raw value
 */
function registerVolume(label: (raw: number) => string): void {
  registerMockObject("volume", {
    type: "DeviceParameter",
    path: `${livePath.track(0).mixerDevice()} volume`,
    properties: {
      name: "Track Volume",
      original_name: "Track Volume",
      is_quantized: 0,
      value: 0.5,
      min: 0,
      max: 1,
    },
    methods: { str_for_value: (raw: unknown) => label(Number(raw)) },
  });
}
