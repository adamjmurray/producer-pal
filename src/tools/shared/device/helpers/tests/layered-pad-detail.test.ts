// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import { layeredPadDetail } from "../pads/layered-pad-detail.ts";
import "#src/live-api-adapter/live-api-extensions.ts";

const RACK = livePath.track(0).device(0);

/**
 * The detail for a pad C1 holding this many layers.
 * @param layers - How many chains the pad holds
 * @param brought - The layer indexes the copy brought
 * @returns The detail
 */
function detailFor(layers: number, brought: number[]): string | undefined {
  const ids = Array.from({ length: layers }, (_, index) => `chain-${index}`);

  registerMockObject("rack", {
    path: RACK,
    type: "RackDevice",
    properties: { can_have_drum_pads: 1, chains: children(...ids) },
  });

  for (const [index, id] of ids.entries()) {
    registerMockObject(id, {
      path: RACK.chain(index),
      type: "DrumChain",
      properties: { in_note: 36 },
    });
  }

  return layeredPadDetail(
    LiveAPI.from("rack"),
    36,
    brought.map((index) => `chain-${index}`),
    "copy",
  );
}

/**
 * Consecutive layer indexes from 0.
 * @param count - How many
 * @returns The indexes
 */
function firstLayers(count: number): number[] {
  return Array.from({ length: count }, (_, index) => index);
}

describe("layeredPadDetail", () => {
  it("lists every layer of a pad that holds 8", () => {
    const rest = [1, 2, 3, 4, 5, 6, 7].map((index) => `t0/d0/pC1/c${index}`);

    expect(detailFor(8, [0])).toBe(
      `layered onto the pad, which now holds 8 layers: t0/d0/pC1/c0 (this copy), ${rest.join(", ")}`,
    );
  });

  it("lists only the layers it brought to a pad that holds more than 8", () => {
    expect(detailFor(9, [0, 1])).toBe(
      "layered onto the pad, which now holds 9 layers; this copy: t0/d0/pC1/c0, t0/d0/pC1/c1",
    );
  });

  it("lists 8 layers it brought to a pad that holds more", () => {
    const own = firstLayers(8).map((index) => `t0/d0/pC1/c${index}`);

    expect(detailFor(17, firstLayers(8))).toBe(
      `layered onto the pad, which now holds 17 layers; this copy: ${own.join(", ")}`,
    );
  });

  it("gives the ends of its run when it brought more than 8 layers", () => {
    expect(detailFor(17, firstLayers(9))).toBe(
      "layered onto the pad, which now holds 17 layers; this copy: 9 layers, t0/d0/pC1/c0 to t0/d0/pC1/c8",
    );
  });

  // A move's chains keep their place in the rack, so others can sit between.
  it("doesn't claim a whole run when other layers sit inside it", () => {
    expect(detailFor(17, [...firstLayers(8), 10])).toBe(
      "layered onto the pad, which now holds 17 layers; this copy: 9 of the layers from t0/d0/pC1/c0 to t0/d0/pC1/c10",
    );
  });

  it("says nothing when none of its chains is on the pad", () => {
    expect(detailFor(2, [5])).toBeUndefined();
  });
});
