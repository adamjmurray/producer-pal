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
});
