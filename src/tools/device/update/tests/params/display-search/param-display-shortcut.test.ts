// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// When a display value can be written straight to the raw param, and when the
// raw value has to be searched for. Called directly, on params built to sit on
// either side of each limit.

import { describe, expect, it } from "vitest";
import "#src/live-api-adapter/live-api-extensions.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import { findRawValueForDisplay } from "#src/tools/device/update/helpers/params/param-display-search.ts";
import { readNumericRange } from "#src/tools/shared/device/helpers/params/param-numeric-range.ts";
import { type ParamStep } from "#src/tools/shared/device/helpers/param-writing.ts";

/**
 * Aim a display value at a param whose display is a function of the raw value.
 * @param raw - The raw range, [min, max]
 * @param display - What str_for_value says at a raw value
 * @param target - The display value to aim at
 * @returns What the search settled on
 */
function aim(
  raw: [number, number],
  display: (raw: number) => string,
  target: number,
): ParamStep<number> {
  registerMockObject("p1", {
    properties: { min: raw[0], max: raw[1], is_quantized: 0 },
    methods: { str_for_value: (value: unknown) => display(Number(value)) },
  });

  const param = LiveAPI.from("id p1");
  const [rawMin, rawMax] = raw;
  const range = readNumericRange(
    param,
    rawMin,
    rawMax,
    display(rawMin),
    display(rawMax),
  );

  return findRawValueForDisplay(param, target, range!, String(target));
}

/**
 * @param step - A step that found a value
 * @returns The value
 */
function valueOf(step: ParamStep<number>): number {
  return (step as { value: number }).value;
}

describe("findRawValueForDisplay — the straight-write shortcut", () => {
  // Within 1% of the raw span counts as the same, so the display value goes in
  // as it is. The span is measured from the raw ends, not summed: -50..50 is a
  // span of 100 wide.
  it("writes the display value as it is when the display is within 1% of the raw", () => {
    const step = aim([-50, 50], (raw) => (raw + 0.5).toFixed(1), 20.5);

    expect(valueOf(step)).toBe(20.5);
  });

  // A whole 1% off is not within 1%: the display runs one unit above the raw
  // value, so the raw value that shows 51 is 50.
  it.each([
    ["low", (raw: number) => (raw + (raw >= 100 ? 0 : 1)).toFixed(1)],
    ["high", (raw: number) => (raw + (raw <= 0 ? 0 : 1)).toFixed(1)],
  ])("searches when the %s end is a whole 1% off", (_end, display) => {
    const step = aim([0, 100], display, 51);

    expect(valueOf(step)).toBeCloseTo(50, 0);
  });

  // Ends that match the raw range don't make the param linear. The middle is
  // checked too, and a label can be off by half its last digit and still pass.
  it.each([
    [1, 1.4],
    [2, 1.03],
  ])(
    "searches when the middle of a %i-decimal display is %f off",
    (decimals, offset) => {
      const display = (raw: number): string =>
        (raw > 0 && raw < 100 ? raw + offset : raw).toFixed(decimals);
      const step = aim([0, 100], display, 30 + offset);

      expect(valueOf(step)).toBeCloseTo(30, 0);
    },
  );
});

describe("findRawValueForDisplay — the searched value", () => {
  // Display 1 to 100 over raw 0 to 1, bunched at the bottom: the first label
  // step covers raw values up to 0.0225. The value written is the middle of the
  // step the target is in, not its edge.
  it("aims at the middle of the lowest step when asked for the lowest display", () => {
    const step = aim([0, 1], (raw) => (1 + 99 * raw ** 2).toFixed(1), 1);

    expect(valueOf(step)).toBeGreaterThan(0.005);
    expect(valueOf(step)).toBeLessThan(0.0225);
  });
});
