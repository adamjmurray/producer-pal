// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A pad copy onto a pad that holds chains stacks with them. The entry says so
// and names every layer, so a caller who didn't mean to can take one back off.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { duplicate } from "#src/tools/actions/duplicate/duplicate.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  LIVE_FAILURE,
  failOnSet,
} from "#src/tools/shared/tests/write-conformance/write-conformance-fixtures.ts";
import {
  clearMockRegistry,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";

vi.mock(import("#src/shared/max/v8-max-console.ts"), () => ({
  maxError: vi.fn(),
  maxLog: vi.fn(),
  emitWarning: vi.fn(),
  emitWarningOnce: vi.fn(),
}));

const RACK = livePath.track(0).device(0);
const NOTES = [36, 38, 40];

/** Whether the chains a copy makes refuse a name. */
let copiesRefuseNames = false;

/**
 * Register a Drum Rack on t0/d0 that copies pads the way Live does: a copied
 * chain goes last in the pad's list and first in the rack's.
 * @param pads - Chain ids on each pad, by note
 */
function registerKit(pads: Record<number, string[]>): void {
  const onPad = new Map(NOTES.map((note) => [note, pads[note] ?? []]));
  const rackOrder = NOTES.flatMap((note) =>
    (onPad.get(note) as string[]).map((id) => ({ id, note })),
  );

  const sync = (): void => {
    for (const [index, { id, note }] of rackOrder.entries()) {
      const chain = registerMockObject(id, {
        path: RACK.chain(index),
        type: "DrumChain",
        properties: { in_note: note },
      });

      if (copiesRefuseNames) {
        failOnSet(chain, "name");
      }
    }

    for (const [note, ids] of onPad) {
      registerMockObject(`pad${note}`, {
        path: RACK.drumPad(note),
        type: "DrumPad",
        properties: { note, chains: children(...ids) },
      });
    }

    registerMockObject("rack", {
      path: RACK,
      type: "RackDevice",
      properties: {
        can_have_drum_pads: 1,
        has_drum_pads: 1,
        drum_pads: children(...NOTES.map((note) => `pad${note}`)),
        chains: children(...rackOrder.map(({ id }) => id)),
      },
      methods: { copy_pad: copyPad },
    });
  };

  const copyPad = (from: unknown, to: unknown): null => {
    const copies = (onPad.get(from as number) as string[]).map(
      (id) => `${id}-copy`,
    );

    (onPad.get(to as number) as string[]).push(...copies);
    rackOrder.unshift(...copies.map((id) => ({ id, note: to as number })));
    sync();

    return null;
  };

  sync();
}

describe("duplicate - drum pad layers", () => {
  beforeEach(() => {
    clearMockRegistry();
    vi.clearAllMocks();
    copiesRefuseNames = false;
  });

  it("says nothing on a copy to an empty pad, however many chains it brings", async () => {
    registerKit({ 36: ["kick", "sub"] });

    expect(
      await duplicate({
        type: "drum-pad",
        id: "pad36",
        toPath: "t0/d0/pE1",
      }),
    ).toStrictEqual({ id: "pad40", path: "t0/d0/pE1" });
  });

  it("names every layer when the pad already had chains, and which are the copy's", async () => {
    registerKit({ 36: ["kick", "sub"], 40: ["tom"] });

    expect(
      await duplicate({
        type: "drum-pad",
        id: "pad36",
        toPath: "t0/d0/pE1",
      }),
    ).toStrictEqual({
      id: "pad40",
      path: "t0/d0/pE1",
      detail:
        "layered onto the pad, which now holds 3 layers: t0/d0/pE1/c0 (this " +
        "copy), t0/d0/pE1/c1 (this copy), t0/d0/pE1/c2",
    });
  });

  it("layers two sources onto one pad, and says so on the one that landed on the other", async () => {
    registerKit({ 36: ["kick"], 38: ["snare"] });

    expect(
      await duplicate({
        type: "drum-pad",
        id: "pad36,pad38",
        toPath: "t0/d0/pE1,t0/d0/pE1",
      }),
    ).toStrictEqual([
      { id: "pad40", path: "t0/d0/pE1" },
      {
        id: "pad40",
        path: "t0/d0/pE1",
        detail:
          "layered onto the pad, which now holds 2 layers: " +
          "t0/d0/pE1/c0 (this copy), t0/d0/pE1/c1",
      },
    ]);
  });

  // The second copy renumbers the first one's layers, so both are named as they
  // are once every copy is made.
  it("names the layers as they are after the last copy", async () => {
    registerKit({ 36: ["kick"], 38: ["snare"], 40: ["tom"] });

    expect(
      await duplicate({
        type: "drum-pad",
        id: "pad36,pad38",
        toPath: "t0/d0/pE1,t0/d0/pE1",
      }),
    ).toStrictEqual([
      {
        id: "pad40",
        path: "t0/d0/pE1",
        detail:
          "layered onto the pad, which now holds 3 layers: " +
          "t0/d0/pE1/c0, t0/d0/pE1/c1 (this copy), t0/d0/pE1/c2",
      },
      {
        id: "pad40",
        path: "t0/d0/pE1",
        detail:
          "layered onto the pad, which now holds 3 layers: " +
          "t0/d0/pE1/c0 (this copy), t0/d0/pE1/c1, t0/d0/pE1/c2",
      },
    ]);
  });

  it("says a copy layered as well as that its name didn't take", async () => {
    copiesRefuseNames = true;
    registerKit({ 36: ["kick"], 40: ["tom"] });

    expect(
      await duplicate({
        type: "drum-pad",
        id: "pad36",
        toPath: "t0/d0/pE1",
        name: "Boom",
      }),
    ).toStrictEqual({
      id: "pad40",
      path: "t0/d0/pE1",
      detail:
        `the pad was copied, but naming its chains failed: ${LIVE_FAILURE}; ` +
        "layered onto the pad, which now holds 2 layers: " +
        "t0/d0/pE1/c0 (this copy), t0/d0/pE1/c1",
    });
  });
});
