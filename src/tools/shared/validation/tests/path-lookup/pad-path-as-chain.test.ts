// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// A bare pad path where a chain is wanted: the pad's only layer, or a refusal
// listing the layers. Every spelling of a nested pad answers the same way.

import { describe, expect, it } from "vitest";
import "#src/live-api-adapter/live-api-extensions.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import { resolvePathForType } from "../../id-per-path.ts";

const OUTER = livePath.track(0).device(0);
const INNER = OUTER.chain(0).device(0);

/**
 * Register a Drum Rack whose chains sit on the given notes.
 * @param id - The rack's id, and the prefix of its chains' ids
 * @param path - The rack's Live path
 * @param inNotes - The in_note of each chain, in rack order
 * @param devices - Ids of the devices in each chain
 */
function registerRack(
  id: string,
  path: typeof OUTER,
  inNotes: number[],
  devices: string[] = [],
): void {
  const chainIds = inNotes.map((_, index) => `${id}-chain-${index}`);

  registerMockObject(id, {
    path: String(path),
    type: "RackDevice",
    properties: {
      can_have_drum_pads: 1,
      chains: children(...chainIds),
      drum_pads: children(),
    },
  });

  for (const [index, chainId] of chainIds.entries()) {
    registerMockObject(chainId, {
      path: path.chain(index),
      type: "DrumChain",
      properties: { in_note: inNotes[index], devices: children(...devices) },
    });
  }
}

/**
 * Register a Drum Rack on t0/d0 with one C1 chain holding a nested Drum Rack.
 * @param innerNotes - The in_note of each of the nested rack's chains
 */
function registerNestedRack(innerNotes: number[]): void {
  registerRack("outer", OUTER, [36], ["inner"]);
  registerRack("inner", INNER, innerNotes);
}

const NESTED_SPELLINGS = [
  "t0/d0/pC1/c0/d0/pD1",
  "t0/d0/pC1/d0/pD1",
  "t0/d0/c0/d0/pD1",
];

describe("a bare pad path as a chain", () => {
  it("resolves to the only layer of a pad", () => {
    registerRack("outer", OUTER, [36, 38]);

    expect(resolvePathForType("chain", "t0/d0/pD1")).toStrictEqual({
      entry: "t0/d0/pD1",
      id: "outer-chain-1",
    });
  });

  it("refuses a stacked pad, listing its layers", () => {
    registerRack("outer", OUTER, [36, 38, 38]);

    expect(resolvePathForType("chain", "t0/d0/pD1")).toStrictEqual({
      entry: "t0/d0/pD1",
      id: null,
      reason:
        'path "t0/d0/pD1" names a drum pad holding 2 layers; name one: ' +
        '"t0/d0/pD1/c0", "t0/d0/pD1/c1"',
      empty: false,
    });
  });

  it("finds nothing on a pad with no layers", () => {
    registerRack("outer", OUTER, [36]);

    expect(resolvePathForType("chain", "t0/d0/pD1")).toStrictEqual({
      entry: "t0/d0/pD1",
      id: null,
      reason: 'chain at path "t0/d0/pD1" does not exist',
      empty: true,
    });
  });

  it.each(NESTED_SPELLINGS)(
    "resolves a nested pad's only layer, spelled %s",
    (path) => {
      registerNestedRack([36, 38]);

      expect(resolvePathForType("chain", path)).toStrictEqual({
        entry: path,
        id: "inner-chain-1",
      });
    },
  );

  it.each(NESTED_SPELLINGS)(
    "refuses a stacked nested pad, spelled %s",
    (path) => {
      registerNestedRack([38, 38]);

      expect(
        resolvePathForType("chain", path, "envelopes target"),
      ).toStrictEqual({
        entry: path,
        id: null,
        reason:
          `envelopes target "${path}" names a drum pad holding 2 layers; ` +
          `name one: "${path}/c0", "${path}/c1"`,
        empty: false,
      });
    },
  );
});
