// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A pad move that stops partway, or whose rack moves on: the entry still names
// the pad the chains landed on, and only the chains that got there.

import { describe, expect, it } from "vitest";
import { deleteMockObject } from "#src/test/mocks/mock-registry.ts";
import {
  type RegisteredMockObject,
  children,
  livePath,
  mockNonExistentObjects,
  registerMockObject,
  updateDevice,
  writesThroughSets,
} from "../update-device-test-helpers.ts";

const REFUSED = "Live said no";
const RACK = livePath.track(0).device(0);

/** The pads the rack lists; one nested in a drum pad lists none. */
const PADS = [36, 38, 40];

/**
 * Register a Drum Rack on t0/d0 with a chain for each note given.
 * @param notes - The pad each chain is on, in rack order
 * @param pads - The notes the rack has DrumPad objects for
 * @returns The chains
 */
function registerRack(notes: number[], pads = PADS): RegisteredMockObject[] {
  registerMockObject("rack", {
    path: RACK,
    type: "RackDevice",
    properties: {
      can_have_drum_pads: 1,
      chains: children(...notes.map((_, index) => `chain-${index}`)),
      drum_pads: children(...pads.map((note) => `pad-${note}`)),
    },
  });

  for (const note of pads) {
    registerMockObject(`pad-${note}`, {
      path: RACK.drumPad(note),
      type: "DrumPad",
      properties: { note },
    });
  }

  return notes.map((in_note, index) => {
    const chain = registerMockObject(`chain-${index}`, {
      path: RACK.chain(index),
      type: "DrumChain",
      properties: { in_note },
    });

    writesThroughSets(chain);

    return chain;
  });
}

/**
 * Make a chain refuse one property and take the rest.
 * @param chain - The chain
 * @param refused - The property that throws
 */
function refusesSet(
  chain: RegisteredMockObject | undefined,
  refused: string,
): void {
  const target = chain as RegisteredMockObject;

  target.set.mockImplementation((property: string, value: unknown) => {
    if (property === refused) {
      throw new Error(REFUSED);
    }

    target.properties[property] = value;
  });
}

describe("updateDevice - where a pad move landed", () => {
  it("names the destination and the chains that got there when a later one throws", () => {
    const [, second] = registerRack([36, 36]);

    refusesSet(second, "in_note");

    expect(
      updateDevice({ path: "t0/d0/pC1", toPath: "t0/d0/pD1" }),
    ).toStrictEqual({
      id: "pad-38",
      path: "t0/d0/pD1",
      chainIds: ["chain-0"],
      detail: `${REFUSED}; already changed: move`,
    });
  });

  it("names the destination when a write after the move throws", () => {
    const [first] = registerRack([36, 36]);

    refusesSet(first, "color");

    expect(
      updateDevice({
        path: "t0/d0/pC1",
        toPath: "t0/d0/pD1",
        color: "#FF0000",
      }),
    ).toStrictEqual({
      id: "pad-38",
      path: "t0/d0/pD1",
      chainIds: ["chain-0", "chain-1"],
      detail: `${REFUSED}; already changed: move`,
    });
  });

  it("throws, having moved nothing, when the first chain won't move", () => {
    const [first, second] = registerRack([36, 36]);

    refusesSet(first, "in_note");

    expect(() =>
      updateDevice({ path: "t0/d0/pC1", toPath: "t0/d0/pD1" }),
    ).toThrow(REFUSED);
    expect(second?.set).not.toHaveBeenCalled();
  });

  // The chain that threw never left C1, so a move onto C1 does layer with it.
  it("counts only the chains that really moved as moved", () => {
    const [, second] = registerRack([36, 36, 38]);

    refusesSet(second, "in_note");

    expect(
      updateDevice({
        path: "t0/d0/pC1,t0/d0/pD1",
        toPath: "t0/d0/pD1,t0/d0/pC1",
      }),
    ).toStrictEqual([
      {
        id: "pad-38",
        path: "t0/d0/pD1",
        chainIds: ["chain-0"],
        detail: `${REFUSED}; already changed: move`,
      },
      {
        id: "pad-36",
        path: "t0/d0/pC1",
        chainIds: ["chain-2"],
        detail:
          "layered onto the pad, which now holds 2 layers: " +
          "t0/d0/pC1/c0, t0/d0/pC1/c1 (this move)",
      },
    ]);
  });

  it("names the pad by path alone on a rack whose pads have no id", () => {
    const [, second] = registerRack([36, 36], []);

    refusesSet(second, "in_note");

    expect(
      updateDevice({ path: "t0/d0/pC1", toPath: "t0/d0/pD1" }),
    ).toStrictEqual({
      path: "t0/d0/pD1",
      chainIds: ["chain-0"],
      detail: `${REFUSED}; already changed: move`,
    });
  });

  // The chain goes on to E1 later, so nothing the first target brought is on D1.
  it("doesn't claim layering for a chain a later target moved on", () => {
    registerRack([36, 36, 38]);

    expect(
      updateDevice({
        id: "chain-0,pad-36",
        toPath: "t0/d0/pD1,t0/d0/pE1",
      }),
    ).toStrictEqual([
      { id: "chain-0", path: "t0/d0/pE1/c0" },
      {
        id: "pad-40",
        path: "t0/d0/pE1",
        chainIds: ["chain-0", "chain-1"],
      },
    ]);
  });

  // One of the pad's layers is there already, but the other one arrives now.
  it("says a pad layers when an earlier target moved one of its chains there", () => {
    registerRack([36, 36, 38]);

    const detail = "layered onto the pad, which now holds 3 layers: ";

    expect(
      updateDevice({
        id: "chain-0,pad-36",
        toPath: "t0/d0/pD1,t0/d0/pD1",
      }),
    ).toStrictEqual([
      {
        id: "chain-0",
        path: "t0/d0/pD1/c0",
        detail: `${detail}t0/d0/pD1/c0 (this move), t0/d0/pD1/c1, t0/d0/pD1/c2`,
      },
      {
        id: "pad-38",
        path: "t0/d0/pD1",
        chainIds: ["chain-0", "chain-1"],
        detail: `${detail}t0/d0/pD1/c0 (this move), t0/d0/pD1/c1 (this move), t0/d0/pD1/c2`,
      },
    ]);
  });

  // C1's own chain went nowhere, so D1's lands on top of it.
  it.each([
    ["first", "t0/d0/pC1,t0/d0/pD1", 1],
    ["last", "t0/d0/pD1,t0/d0/pC1", 0],
  ])(
    "says a pad layers onto one moved onto itself %s",
    (_order, path, landed) => {
      registerRack([36, 38]);

      const entries = updateDevice({
        path,
        toPath: "t0/d0/pC1,t0/d0/pC1",
      }) as unknown[];

      expect(entries[landed]).toStrictEqual({
        id: "pad-36",
        path: "t0/d0/pC1",
        chainIds: ["chain-1"],
        detail:
          "layered onto the pad, which now holds 2 layers: " +
          "t0/d0/pC1/c0, t0/d0/pC1/c1 (this move)",
      });
      expect(entries[1 - landed]).toStrictEqual({
        id: "pad-36",
        path: "t0/d0/pC1",
        chainIds: ["chain-0"],
      });
    },
  );

  it("lists only the chains still on the pad when a later target took one", () => {
    registerRack([36, 36, 38]);

    expect(
      updateDevice({
        path: "t0/d0/pC1,t0/d0/pC1/c0",
        toPath: "t0/d0/pD1,t0/d0/pE1",
      }),
    ).toStrictEqual([
      {
        id: "pad-38",
        path: "t0/d0/pD1",
        chainIds: ["chain-1"],
        detail:
          "a later target in this call moved 1 of its chains to another pad; " +
          "layered onto the pad, which now holds 2 layers: " +
          "t0/d0/pD1/c0 (this move), t0/d0/pD1/c1",
      },
      { id: "chain-0", path: "t0/d0/pE1/c0" },
    ]);
  });

  it("lists no chains when later targets took them all", () => {
    registerRack([36]);

    expect(
      updateDevice({
        path: "t0/d0/pC1,t0/d0/pC1/c0",
        toPath: "t0/d0/pD1,t0/d0/pE1",
      }),
    ).toStrictEqual([
      {
        id: "pad-38",
        path: "t0/d0/pD1",
        chainIds: [],
        detail:
          "a later target in this call moved 1 of its chains to another pad",
      },
      { id: "chain-0", path: "t0/d0/pE1/c0" },
    ]);
  });

  it("says a second pad moved onto an empty pad layers with the first", () => {
    registerRack([36, 38]);

    expect(
      updateDevice({
        path: "t0/d0/pC1,t0/d0/pD1",
        toPath: "t0/d0/pE1,t0/d0/pE1",
      }),
    ).toStrictEqual([
      { id: "pad-40", path: "t0/d0/pE1", chainIds: ["chain-0"] },
      {
        id: "pad-40",
        path: "t0/d0/pE1",
        chainIds: ["chain-1"],
        detail:
          "layered onto the pad, which now holds 2 layers: " +
          "t0/d0/pE1/c0, t0/d0/pE1/c1 (this move)",
      },
    ]);
  });

  it("keeps the destination's path when a later target deletes the rack", () => {
    const [, second] = registerRack([36, 40]);

    // Stands in for a preset or sample swap that replaces what holds the pad.
    second?.set.mockImplementation(() => {
      for (const id of ["rack", "pad-36", "pad-38", "pad-40", "chain-0"]) {
        deleteMockObject(id);
      }

      mockNonExistentObjects();
    });

    expect(
      (
        updateDevice({
          path: "t0/d0/pC1,t0/d0/pE1",
          toPath: "t0/d0/pD1,t0/d0/pC1",
        }) as unknown[]
      )[0],
    ).toStrictEqual({
      id: "pad-38",
      path: "t0/d0/pD1",
      chainIds: ["chain-0"],
      detail: "no longer exists: a later target in this call replaced it",
    });
  });
});
