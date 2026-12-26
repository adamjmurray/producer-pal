// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// A pad of a Drum Rack nested in a pad has two spellings, through the outer pad
// or through its chain index. Both name the whole pad. It has no DrumPad
// object, so its entry goes by path.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { setupSelectMock } from "#src/test/focus-test-helpers.ts";
import { deleteMockObject } from "#src/test/mocks/mock-registry.ts";
import {
  type RegisteredMockObject,
  children,
  livePath,
  mockNonExistentObjects,
  registerMockObject,
  updateDevice,
  writesThroughSets,
} from "./update-device-test-helpers.ts";

vi.mock(import("#src/tools/session/select.ts"), () => ({
  select: vi.fn(),
}));

const OUTER = livePath.track(0).device(0);
const NESTED = OUTER.chain(0).device(0);
const PAD_SPELLING = "t0/d0/pC1/c0/d0";
const SPELLINGS = [
  ["pad", PAD_SPELLING],
  ["implied-chain", "t0/d0/pC1/d0"],
  ["chain-index", "t0/d0/c0/d0"],
];
const REFUSED_MOVE = expect.stringContaining(
  "does not name a pad in this rack",
);

/**
 * Register a Drum Rack on t0/d0 whose C1 pad holds a Drum Rack.
 * @param notes - The pad each nested chain is on, in rack order
 * @returns The nested chains, `n0` up
 */
function registerNestedRack(notes: number[]): RegisteredMockObject[] {
  registerMockObject("outer", {
    path: OUTER,
    type: "RackDevice",
    properties: {
      can_have_drum_pads: 1,
      chains: children("outer-chain"),
      drum_pads: children("pad-36"),
    },
  });
  registerMockObject("pad-36", {
    path: OUTER.drumPad(36),
    type: "DrumPad",
    properties: { note: 36 },
  });
  registerMockObject("outer-chain", {
    path: OUTER.chain(0),
    type: "DrumChain",
    properties: { in_note: 36, devices: children("nested") },
  });
  registerMockObject("nested", {
    path: NESTED,
    type: "RackDevice",
    properties: {
      can_have_drum_pads: 1,
      drum_pads: [],
      chains: children(...notes.map((_, index) => `n${index}`)),
    },
  });

  return notes.map((in_note, index) => {
    const chain = registerMockObject(`n${index}`, {
      path: NESTED.chain(index),
      type: "DrumChain",
      properties: { in_note, devices: children() },
    });

    writesThroughSets(chain);

    return chain;
  });
}

describe("updateDevice - a pad of a nested Drum Rack", () => {
  const selectMock = setupSelectMock();

  beforeEach(() => {
    mockNonExistentObjects();
  });

  it.each(SPELLINGS)("moves every layer by the %s spelling", (_name, rack) => {
    const chains = registerNestedRack([38, 38]);

    expect(
      updateDevice({ path: `${rack}/pD1`, toPath: `${rack}/pE1` }),
    ).toStrictEqual({
      path: `${PAD_SPELLING}/pE1`,
      chainIds: ["n0", "n1"],
    });
    expect(chains.map((c) => c.properties.in_note)).toStrictEqual([40, 40]);
  });

  it("moves every layer by the path its own move returned", () => {
    const chains = registerNestedRack([38, 38]);
    const { path } = updateDevice({
      path: `${PAD_SPELLING}/pD1`,
      toPath: `${PAD_SPELLING}/pE1`,
    }) as { path: string };

    expect(updateDevice({ path, toPath: `${PAD_SPELLING}/pF1` })).toStrictEqual(
      {
        path: `${PAD_SPELLING}/pF1`,
        chainIds: ["n0", "n1"],
      },
    );
    expect(chains.map((c) => c.properties.in_note)).toStrictEqual([41, 41]);
  });

  // The chain-index spelling is being retired, so it isn't echoed.
  it.each([
    ["pad", PAD_SPELLING, PAD_SPELLING],
    ["implied-chain", "t0/d0/pC1/d0", "t0/d0/pC1/d0"],
    ["chain-index", "t0/d0/c0/d0", PAD_SPELLING],
  ])("writes every layer by the %s spelling", (_name, rack, answered) => {
    const chains = registerNestedRack([38, 38, 40]);

    expect(updateDevice({ path: `${rack}/pD1`, mute: true })).toStrictEqual({
      path: `${answered}/pD1`,
      chainIds: ["n0", "n1"],
    });
    expect(chains.map((c) => c.properties.mute)).toStrictEqual([
      1,
      1,
      undefined,
    ]);
  });

  it.each(SPELLINGS)("swaps two pads by the %s spelling", (_name, rack) => {
    const chains = registerNestedRack([38, 38, 40]);

    expect(
      updateDevice({
        path: `${rack}/pD1,${rack}/pE1`,
        toPath: `${rack}/pE1,${rack}/pD1`,
      }),
    ).toStrictEqual([
      { path: `${PAD_SPELLING}/pE1`, chainIds: ["n0", "n1"] },
      { path: `${PAD_SPELLING}/pD1`, chainIds: ["n2"] },
    ]);
    expect(chains.map((c) => c.properties.in_note)).toStrictEqual([40, 40, 38]);
  });

  it("moves one layer when the path names it", () => {
    const chains = registerNestedRack([38, 38]);

    updateDevice({
      path: `${PAD_SPELLING}/pD1/c1`,
      toPath: `${PAD_SPELLING}/pE1`,
    });

    expect(chains.map((c) => c.properties.in_note)).toStrictEqual([38, 40]);
  });

  it("skips per-layer settings on a stacked pad", () => {
    registerNestedRack([38, 38]);

    expect(() =>
      updateDevice({ path: `${PAD_SPELLING}/pD1`, name: "Kick" }),
    ).toThrow(`Set them on ${PAD_SPELLING}/pD1/c0, ${PAD_SPELLING}/pD1/c1.`);
  });

  it("skips a pad whose only setting was refused, by the caller's path", () => {
    registerNestedRack([38, 38, 40]);
    const rack = "t0/d0/pC1/d0";

    expect(
      updateDevice({ path: `${rack}/pD1,${rack}/pE1`, name: "Kick,Snare" }),
    ).toStrictEqual([
      {
        path: `${rack}/pD1`,
        ok: false,
        detail: expect.stringContaining("the pad has 2 layers"),
      },
      { path: `${rack}/pE1`, chainIds: ["n2"] },
    ]);
  });

  // The rack's own pad moves, so the spelling through it names nothing now.
  it("re-spells a pad whose outer pad a later target moved", () => {
    registerNestedRack([38]);
    writesThroughSets(
      registerMockObject("outer-chain", {
        path: OUTER.chain(0),
        type: "DrumChain",
        properties: { in_note: 36, devices: children("nested") },
      }),
    );

    const entries = updateDevice({
      path: "t0/d0/pC1/d0/pD1,t0/d0/pC1/c0",
      toPath: "t0/d0/pE1,t0/d0/pF1",
      chokeGroup: 3,
    }) as unknown[];

    expect(entries[0]).toStrictEqual({
      path: "t0/d0/pF1/c0/d0/pD1",
      chainIds: ["n0"],
      detail: REFUSED_MOVE,
    });
  });

  it("names the catch-all pad", () => {
    registerNestedRack([-1]);

    expect(
      updateDevice({ path: `${PAD_SPELLING}/p*`, mute: true }),
    ).toStrictEqual({ path: `${PAD_SPELLING}/p*`, chainIds: ["n0"] });
  });

  it.each([{ mute: true }, { toPath: `${PAD_SPELLING}/pE1` }])(
    "focuses the pad's first chain, since the pad has no id: %o",
    (args) => {
      registerNestedRack([38, 38]);
      updateDevice({ ...args, path: `${PAD_SPELLING}/pD1`, focus: true });

      expect(selectMock.get()).toHaveBeenCalledExactlyOnceWith({
        id: "n0",
        detailView: "device",
      });
    },
  );

  it.each([`${PAD_SPELLING}/pG1`, "t0/d0/pC1/c0/d5/pD1"])(
    "refuses %s, where there is no pad",
    (path) => {
      registerNestedRack([38]);

      expect(() => updateDevice({ path, mute: true })).toThrow(
        `nothing at path "${path}"`,
      );
    },
  );

  it.each([
    ["written in place", { mute: true }, "pD1", ["n0"]],
    ["moved", { toPath: `${PAD_SPELLING}/pF1` }, "pF1", ["n0"]],
  ])(
    "says a pad %s is gone when a later target removes its rack",
    (_name, args, pad, chainIds) => {
      const [, later] = registerNestedRack([38, 40]);

      // Stands in for a preset that replaces the rack.
      later?.set.mockImplementation(() => {
        for (const id of ["nested", "n0", "n1"]) {
          deleteMockObject(id);
        }
      });

      const { toPath } = args as { toPath?: string };
      const entries = updateDevice({
        ...args,
        path: `${PAD_SPELLING}/pD1,${PAD_SPELLING}/pE1`,
        ...(toPath != null && { toPath: `${toPath},${PAD_SPELLING}/pG1` }),
      }) as unknown[];

      expect(entries[0]).toStrictEqual({
        path: `${PAD_SPELLING}/${pad}`,
        chainIds,
        detail: "no longer exists: a later target in this call replaced it",
      });
    },
  );
});

// The move is refused, so the entry stays on the pad the call named, and
// another target can still take its chains.
describe("updateDevice - a pad that stayed while another target took a chain", () => {
  const pad = `${PAD_SPELLING}/pD1`;
  const layer = "n0";

  beforeEach(() => {
    mockNonExistentObjects();
  });

  it("lists only the chains left when a later target took one", () => {
    registerNestedRack([38, 38]);

    expect(
      updateDevice({
        path: `${pad},${pad}/c0`,
        toPath: `t0/d0/pE1,${PAD_SPELLING}/pE1`,
        mute: true,
      }),
    ).toStrictEqual([
      {
        path: pad,
        chainIds: ["n1"],
        detail: expect.stringMatching(
          /does not name a pad in this rack.*; a later target in this call moved 1 of its chains to another pad$/,
        ),
      },
      { id: layer, path: `${PAD_SPELLING}/pE1/c0` },
    ]);
  });

  it("says an earlier target took it when one did", () => {
    registerNestedRack([38, 38]);

    expect(
      updateDevice({
        path: `${pad}/c0,${pad}`,
        toPath: `${PAD_SPELLING}/pE1,t0/d0/p*`,
        mute: true,
      }),
    ).toStrictEqual([
      { id: layer, path: `${PAD_SPELLING}/pE1/c0` },
      {
        path: pad,
        chainIds: ["n1"],
        detail: expect.stringMatching(
          /; an earlier target in this call moved 1 of its chains to another pad, where this target's settings still reached it$/,
        ),
      },
    ]);
  });

  it("says its own values reached the chains an earlier target took", () => {
    const chains = registerNestedRack([38, 38, 38]);

    expect(
      updateDevice({
        path: `${pad}/c0,${pad}/c1,${pad}`,
        toPath: `${PAD_SPELLING}/pE1,${PAD_SPELLING}/pF1,t1/d0/pE1`,
        mappedPitch: "C3,C3,D3",
      }),
    ).toStrictEqual([
      { id: "n0", path: `${PAD_SPELLING}/pE1/c0` },
      { id: "n1", path: `${PAD_SPELLING}/pF1/c0` },
      {
        path: pad,
        chainIds: ["n2"],
        detail: expect.stringMatching(
          /; an earlier target in this call moved 2 of its chains to another pad, where this target's settings still reached them$/,
        ),
      },
    ]);
    expect(chains.map((c) => c.properties.out_note)).toStrictEqual([
      62, 62, 62,
    ]);
  });

  // The mute goes to the DrumPad, which no longer holds the chain.
  it("doesn't claim a mute on the DrumPad reached a chain that left", () => {
    registerNestedRack([38]);
    writesThroughSets(
      registerMockObject("outer-chain", {
        path: OUTER.chain(0),
        type: "DrumChain",
        properties: { in_note: 36, devices: children("nested") },
      }),
    );

    const entries = updateDevice({
      path: "t0/d0/pC1/c0,t0/d0/pC1",
      toPath: "t0/d0/pD1,t0/d0/p*",
      mute: true,
    }) as unknown[];

    expect(entries[1]).toStrictEqual({
      id: "pad-36",
      path: "t0/d0/pC1",
      chainIds: [],
      detail: expect.stringMatching(
        /; an earlier target in this call moved 1 of its chains to another pad$/,
      ),
    });
  });

  it.each([
    [
      ["n0"],
      ["n1"],
      "1 of its chains no longer exists: a later target in this call replaced it",
    ],
    [
      ["n0", "n1"],
      [],
      "2 of its chains no longer exist: a later target in this call replaced them",
    ],
  ])(
    "says chains %j are gone when a later target deleted them",
    (deleted, left, detail) => {
      const [, , later] = registerNestedRack([38, 38, 40]);

      later?.set.mockImplementation(() => {
        for (const id of deleted) {
          deleteMockObject(id);
        }
      });

      const entries = updateDevice({
        path: `${pad},${PAD_SPELLING}/pE1`,
        mute: true,
      }) as unknown[];

      expect(entries[0]).toStrictEqual({ path: pad, chainIds: left, detail });
    },
  );

  it("does the same for a pad with an id", () => {
    registerNestedRack([38]);
    writesThroughSets(
      registerMockObject("outer-chain", {
        path: OUTER.chain(0),
        type: "DrumChain",
        properties: { in_note: 36, devices: children("nested") },
      }),
    );

    expect(
      updateDevice({
        path: "t0/d0/pC1,t0/d0/pC1/c0",
        toPath: "t0/d0/p*,t0/d0/pD1",
        chokeGroup: 3,
      }),
    ).toStrictEqual([
      {
        id: "pad-36",
        path: "t0/d0/pC1",
        chainIds: [],
        detail: expect.stringMatching(
          /catch-all.*; a later target in this call moved 1 of its chains to another pad$/,
        ),
      },
      { id: "outer-chain", path: "t0/d0/pD1/c0" },
    ]);
  });

  it("keeps every chain when none left", () => {
    registerNestedRack([38, 38]);

    expect(
      updateDevice({ path: pad, toPath: "t0/d0/pE1", mute: true }),
    ).toStrictEqual({
      path: pad,
      chainIds: ["n0", "n1"],
      detail: REFUSED_MOVE,
    });
  });
});
