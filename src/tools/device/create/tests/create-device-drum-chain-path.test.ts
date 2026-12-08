// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Pad C1 holds two layers and pad D1 one, so the rack's two chain numberings
// disagree: pC1/c0 and pC1/c1 are chains 0 and 2, and pD1/c0 is chain 1.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api-property-helpers.ts";
import {
  lookupMockObject,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  LAYERED_CHAIN_NOTES,
  registerLayeredDrumRack,
} from "#src/tools/device/tests/helpers/device-rack-fixtures.ts";
import { createDevice } from "../create-device.ts";

vi.mock(import("#src/shared/max/v8-max-console.ts"), () => ({
  emitWarning: vi.fn(),
  emitWarningOnce: vi.fn(),
}));

/** Register the layered rack, each chain's insert answering with its own device. */
function registerLayeredPads(): void {
  registerLayeredDrumRack({
    chainMethods: (index) => ({
      insert_device: () => ["id", `device-in-chain-${String(index)}`],
    }),
  });

  for (const index of LAYERED_CHAIN_NOTES.keys()) {
    registerMockObject(`device-in-chain-${String(index)}`, {
      path: livePath.track(0).device(0).chain(index).device(0),
    });
  }
}

describe("createDevice — drum chain path spelling", () => {
  beforeEach(registerLayeredPads);

  it("echoes the pad spelling the call supplied", async () => {
    expect(
      await createDevice({ device: "Simpler", path: "t0/d0/pC1/c1" }),
    ).toStrictEqual({ id: "device-in-chain-2", path: "t0/d0/pC1/c1/d0" });
  });

  // Rack-relative still resolves the input, but the result always teaches the
  // pad spelling — that is the only one a comma-separated toPath can trust once
  // a pad is layered.
  it("reports the pad spelling even when the call supplied the rack-relative one", async () => {
    expect(
      await createDevice({ device: "Simpler", path: "t0/d0/c2" }),
    ).toStrictEqual({ id: "device-in-chain-2", path: "t0/d0/pC1/c1/d0" });
  });

  // "c1" and "pD1/c0" are two spellings of the same chain (rack chain 1 is
  // pD1's only layer) — proof the two converge on one canonical, pad-relative
  // result regardless of which one the caller wrote.
  it("resolves c1 to the chain pD1/c0 names, and reports it that way either way", async () => {
    expect(
      await createDevice({ device: "Simpler", path: "t0/d0/c1" }),
    ).toStrictEqual({ id: "device-in-chain-1", path: "t0/d0/pD1/c0/d0" });
    expect(
      await createDevice({ device: "Simpler", path: "t0/d0/pD1/c0" }),
    ).toStrictEqual({ id: "device-in-chain-1", path: "t0/d0/pD1/c0/d0" });
  });

  it("keeps the caller's pad spelling when the path names a position", async () => {
    expect(
      await createDevice({ device: "Simpler", path: "t0/d0/pC1/c1/d0" }),
    ).toStrictEqual({ id: "device-in-chain-2", path: "t0/d0/pC1/c1/d0" });
  });

  it("spells a pad's first layer through the pad it was written with", async () => {
    expect(
      await createDevice({ device: "Simpler", path: "t0/d0/pC1" }),
    ).toStrictEqual({ id: "device-in-chain-0", path: "t0/d0/pC1/d0" });
  });

  it("names a pad's device where it sits once a later entry pushes the rack along", async () => {
    // Live sorts a MIDI effect to the front, so the rack slides to d1.
    registerMockObject("track-0", {
      path: livePath.track(0),
      methods: {
        insert_device: () => {
          registerMockObject("drum-rack", {
            path: livePath.track(0).device(1),
            type: "RackDevice",
            properties: {
              chains: children("chain-0", "chain-1", "chain-2"),
              can_have_drum_pads: 1,
            },
          });

          for (const [index, inNote] of LAYERED_CHAIN_NOTES.entries()) {
            const chain = livePath.track(0).device(1).chain(index);

            registerMockObject(`chain-${String(index)}`, {
              path: chain,
              type: "DrumChain",
              properties: { in_note: inNote, devices: children() },
            });
            registerMockObject(`device-in-chain-${String(index)}`, {
              path: chain.device(0),
            });
          }

          registerMockObject("arp", { path: livePath.track(0).device(0) });

          return ["id", "arp"];
        },
      },
    });

    expect(
      await createDevice({
        device: "Simpler,Arpeggiator",
        path: "t0/d0/pC1,t0",
      }),
    ).toStrictEqual([
      // C1 is layered, so its own spelling names the layer.
      { id: "device-in-chain-0", path: "t0/d1/pC1/c0/d0" },
      { id: "arp", path: "t0/d0" },
    ]);
  });
});

// An index into a drum pad that already has its chain is judged by the chain
// itself, not refused as if the path would make a new one.
describe("createDevice — index into an existing drum pad", () => {
  beforeEach(() => {
    registerLayeredDrumRack({
      // Pad D1 is chain 1, and it already holds one device.
      chainProperties: (index) =>
        index === 1 ? { devices: children("held") } : {},
      chainMethods: (index) => ({
        insert_device: () => ["id", `new-in-chain-${String(index)}`],
      }),
    });
    registerMockObject("held", {
      path: livePath.track(0).device(0).chain(1).device(0),
    });
    registerMockObject("new-in-chain-1", {
      path: livePath.track(0).device(0).chain(1).device(1),
    });
  });

  it("inserts after the pad's existing device", async () => {
    expect(
      await createDevice({ device: "Simpler", path: "t0/d0/pD1/d1" }),
    ).toStrictEqual({ id: "new-in-chain-1", path: "t0/d0/pD1/d1" });
    expect(lookupMockObject("chain-1")?.call).toHaveBeenCalledWith(
      "insert_device",
      "Simpler",
      1,
    );
  });
});

// A pad with no chain yet gets one when something is made on it, so a slot past
// the start of that chain is refused: there is nothing before it.
describe("createDevice — index into a drum pad that has no chain", () => {
  beforeEach(registerLayeredPads);

  it.each([
    ["t0/d0/pE1/d1", "pad's chain"],
    ["t0/d0/pE1/c0/d1", "pad's first layer"],
    ["t0/d0/pC1/c1/d3", "layer that is there but empty"],
  ])("refuses %s, a slot past the start of the %s", async (path) => {
    await expect(createDevice({ device: "Simpler", path })).rejects.toThrow(
      `"${path}" is past the end of a container holding 0 devices`,
    );
  });

  it.each(["t0/d0/pE1/d0", "t0/d0/pE1/d+", "t0/d0/pE1/c1/d0"])(
    "makes the chain for %s, which starts at the first slot or the end",
    async (path) => {
      expect(await createDevice({ device: "Simpler", path })).toStrictEqual(
        expect.objectContaining({ created: expect.any(String) }),
      );
    },
  );
});
