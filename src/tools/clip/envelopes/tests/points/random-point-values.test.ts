// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type DisplayEnvelopePoint,
  type WrittenEnvelopePoint,
} from "#src/notation/barbeat/envelope/envelope-notation.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  mockNonExistentObjects,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { type RawPoints } from "#src/tools/clip/envelopes/points/display-point-values.ts";
import {
  randomPointValues,
  targetLimits,
  type ParameterLimits,
} from "#src/tools/clip/envelopes/points/random-point-values.ts";

const LIMITS: ParameterLimits = { min: 0, max: 1, quantized: false };

/**
 * A stand-in conversion: display values become their length, so a test can
 * tell what was converted and what was not.
 * @param points - The points to convert
 * @returns Each point with a raw value
 */
function toRaw(points: readonly DisplayEnvelopePoint[]): RawPoints {
  return {
    points: points.map((point) => ({
      ...point,
      value: "display" in point ? point.display.length : point.value,
    })) as RawPoints["points"],
  };
}

describe("randomPointValues", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("converts a line with no rand() as it is, without reading the parameter", () => {
    const points = [
      { time: 0, value: 0.5 },
      { time: 1, jump: true, display: "-6 dB" },
    ] as WrittenEnvelopePoint[];
    const convert = vi.fn(toRaw);
    const limits = vi.fn(() => LIMITS);

    randomPointValues(points, convert, limits);

    expect(convert).toHaveBeenCalledExactlyOnceWith(points);
    expect(limits).not.toHaveBeenCalled();
  });

  it("returns one point per written point, converting the others and rolling the rand() ones", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);

    const { points } = randomPointValues(
      [
        { time: 0, rand: { min: { display: "a" }, max: 1 } },
        { time: 1, value: 0.25 },
        { time: 2, jump: true, display: "-6 dB" },
        { time: 3, rand: { min: { display: "a" }, max: { display: "abc" } } },
      ] as WrittenEnvelopePoint[],
      toRaw,
      () => LIMITS,
    );

    // "a" converts to 1 and "abc" to 3. A rand() point keeps its own time.
    expect(points).toStrictEqual([
      { time: 0, value: 1 },
      { time: 1, value: 0.25 },
      { time: 2, jump: true, display: "-6 dB", value: 5 },
      { time: 3, value: 1 },
    ]);
  });

  it("rolls a rand() point between the raw values of its ends", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);

    const { points } = randomPointValues(
      [
        { time: 0, rand: { min: { display: "ab" }, max: { display: "abcd" } } },
        { time: 1, value: 0.25 },
      ] as WrittenEnvelopePoint[],
      toRaw,
      () => LIMITS,
    );

    expect(points).toStrictEqual([
      { time: 0, value: 3 },
      { time: 1, value: 0.25 },
    ]);
  });

  it("rolls a whole option of a list, as likely as any other", () => {
    const roll = (random: number, min: number, max: number): number => {
      vi.spyOn(Math, "random").mockReturnValue(random);

      return randomPointValues(
        [{ time: 0, rand: { min, max } }] as WrittenEnvelopePoint[],
        toRaw,
        () => ({ min: 0, max: 5, quantized: true }),
      ).points[0]?.value as number;
    };

    expect(roll(0, 1, 3)).toBe(1);
    expect(roll(0.5, 1, 3)).toBe(2);
    expect(roll(0.99, 1, 3)).toBe(3);
    // Ends the other way round, and none inside: the nearest to the middle.
    expect(roll(0.5, 3, 1)).toBe(2);
    expect(roll(0.5, 1.2, 1.4)).toBe(1);
  });

  it("refuses an end outside the parameter's range, naming the range", () => {
    expect(() =>
      randomPointValues(
        [{ time: 0, rand: { min: 0.5, max: 2 } }] as WrittenEnvelopePoint[],
        toRaw,
        () => LIMITS,
      ),
    ).toThrow(
      "not written: rand() end 2 is outside the parameter's range 0..1",
    );
    expect(() =>
      randomPointValues(
        [{ time: 0, rand: { min: -0.5, max: 1 } }] as WrittenEnvelopePoint[],
        toRaw,
        () => LIMITS,
      ),
    ).toThrow("rand() end -0.5 is outside");
  });

  it("says what a bare rand() stands for when it is outside the range", () => {
    expect(() =>
      randomPointValues(
        [
          { time: 0, rand: { min: -1, max: 1, bare: true } },
        ] as WrittenEnvelopePoint[],
        toRaw,
        () => LIMITS,
      ),
    ).toThrow(
      "not written: rand() is -1 to 1, outside the parameter's range 0..1; give a range: rand(min, max)",
    );
    // Spelled out, it is an end like any other.
    expect(() =>
      randomPointValues(
        [{ time: 0, rand: { min: -1, max: 1 } }] as WrittenEnvelopePoint[],
        toRaw,
        () => LIMITS,
      ),
    ).toThrow("rand() end -1 is outside");
  });

  it("takes display ends as they come, whatever the range", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);

    expect(() =>
      randomPointValues(
        [
          { time: 0, rand: { min: { display: "loud" }, max: 1 } },
        ] as WrittenEnvelopePoint[],
        toRaw,
        () => LIMITS,
      ),
    ).not.toThrow();
  });

  it("rolls with no range check when the limits can't be read", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);

    expect(
      randomPointValues(
        [{ time: 0, rand: { min: 5, max: 9 } }] as WrittenEnvelopePoint[],
        toRaw,
        () => undefined,
      ).points,
    ).toStrictEqual([{ time: 0, value: 5 }]);
  });
});

describe("targetLimits", () => {
  const TRACK = { kind: "regular", index: 0 } as const;
  const VOLUME = { parameter: "volume" };

  /**
   * Put the track's volume in the Set.
   * @param properties - What the parameter reads
   */
  function setVolume(properties: Record<string, unknown>): void {
    mockNonExistentObjects();
    registerMockObject("track", { path: livePath.track(0), type: "Track" });
    registerMockObject("volume", {
      type: "DeviceParameter",
      path: `${livePath.track(0).mixerDevice()} volume`,
      properties,
    });
  }

  it("reads the range, and whether the parameter is an option list", () => {
    setVolume({ min: 0, max: 1, is_quantized: 0 });
    expect(targetLimits(VOLUME, TRACK)).toStrictEqual({
      min: 0,
      max: 1,
      quantized: false,
    });

    setVolume({ min: 0, max: 3, is_quantized: 1 });
    expect(targetLimits(VOLUME, TRACK)).toStrictEqual({
      min: 0,
      max: 3,
      quantized: true,
    });
  });

  it("reads nothing from a parameter that isn't there", () => {
    mockNonExistentObjects();
    registerMockObject("track", { path: livePath.track(0), type: "Track" });

    expect(targetLimits(VOLUME, TRACK)).toBeUndefined();
  });

  it("reads nothing from a device path it can't walk", () => {
    setVolume({ min: 0, max: 1 });

    expect(
      targetLimits({ device: "nope", parameter: 0 }, TRACK),
    ).toBeUndefined();
  });

  it("reads nothing from a parameter missing either end of its range", () => {
    setVolume({ max: 1 });
    expect(targetLimits(VOLUME, TRACK)).toBeUndefined();

    setVolume({ min: 0 });
    expect(targetLimits(VOLUME, TRACK)).toBeUndefined();
  });
});
