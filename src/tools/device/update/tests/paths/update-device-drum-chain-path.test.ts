// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Pad C1 holds two layers and pad D1 one, so the rack's two chain numberings
// disagree: pC1/c0 and pC1/c1 are chains 0 and 2, and pD1/c0 is chain 1.

import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  MOVED_OFF_TRACK,
  children,
  livePath,
  mockNonExistentObjects,
  mockWorkingDeviceMoves,
  registerMockObject,
  updateDevice,
  writesThroughSets,
} from "../update-device-test-helpers.ts";
import {
  LAYERED_CHAIN_NOTES,
  registerLayeredDrumRack,
} from "#src/tools/device/tests/helpers/device-rack-fixtures.ts";
import { writtenContainer } from "#src/tools/device/update/helpers/call/resolve-device-target.ts";

vi.mock(import("#src/shared/max/v8-max-console.ts"), () => ({
  emitWarning: vi.fn(),
  emitWarningOnce: vi.fn(),
}));

/** A plain device on its own track, outside the drum rack. */
function registerPlainDevice(): void {
  registerMockObject("track-1", { path: livePath.track(1) });
  registerMockObject("plain-dev", {
    path: livePath.track(1).device(0),
    type: "PluginDevice",
  });
}

describe("updateDevice — drum chain path spelling", () => {
  beforeEach(() => {
    registerLayeredDrumRack({
      chainProperties: (index) => ({
        devices: children(`dev-${String(index)}`),
      }),
    });

    for (const index of LAYERED_CHAIN_NOTES.keys()) {
      registerMockObject(`dev-${String(index)}`, {
        path: livePath.track(0).device(0).chain(index).device(0),
        type: "PluginDevice",
      });
    }
  });

  it("echoes the pad spelling the call supplied", () => {
    expect(
      updateDevice({ path: "t0/d0/pC1/c1/d0", name: "Kick" }),
    ).toStrictEqual({ id: "dev-2", path: "t0/d0/pC1/c1/d0" });
  });

  // Rack-relative still resolves the input, but the result always teaches the
  // pad spelling — that is the only one a comma-separated toPath can trust once
  // a pad is layered.
  it("reports the pad spelling even when the call supplied the rack-relative one", () => {
    expect(updateDevice({ path: "t0/d0/c2/d0", name: "Kick" })).toStrictEqual({
      id: "dev-2",
      path: "t0/d0/pC1/c1/d0",
    });
  });

  // "c1" and "pD1/c0" are two spellings of the same chain (rack chain 1 is
  // pD1's only layer) — proof the two converge on one canonical, pad-relative
  // result regardless of which one the caller wrote.
  it("resolves c1 to the chain pD1/c0 names, and reports it that way either way", () => {
    expect(updateDevice({ path: "t0/d0/c1/d0", name: "Snare" })).toStrictEqual({
      id: "dev-1",
      path: "t0/d0/pD1/c0/d0",
    });
    expect(
      updateDevice({ path: "t0/d0/pD1/c0/d0", name: "Snare" }),
    ).toStrictEqual({ id: "dev-1", path: "t0/d0/pD1/c0/d0" });
  });

  it("spells a pad's first layer through the pad it was written with", () => {
    expect(updateDevice({ path: "t0/d0/pC1/d0", name: "Kick" })).toStrictEqual({
      id: "dev-0",
      path: "t0/d0/pC1/d0",
    });
  });

  // A chain's container is the rack, not the pad the path spells it through, so
  // the pad half is never grafted onto the front of the chain's own segments.
  it("leaves a chain path alone", () => {
    expect(updateDevice({ path: "t0/d0/pC1/c0", name: "Kick" })).toStrictEqual({
      id: "chain-0",
      path: "t0/d0/pC1/c0",
    });
  });

  // An id-addressed call spelled no container, so nothing is echoed and the
  // path is derived — pad-relative, same as any other derived drum chain path.
  it("keeps the derived spelling for a call that named no path", () => {
    expect(updateDevice({ id: "dev-2", name: "Kick" })).toStrictEqual({
      id: "dev-2",
      path: "t0/d0/pC1/c1/d0",
    });
  });

  it("leaves a device outside a drum rack alone", () => {
    registerPlainDevice();

    expect(updateDevice({ path: "t1/d0", name: "Reverb" })).toStrictEqual({
      id: "plain-dev",
      path: "t1/d0",
    });
  });

  // The pad the call named is empty once its only chain leaves it, so the
  // container spelling resolves to nothing and there is nothing to echo. Two
  // ways a pad comes up empty: with a DrumPad object still on it, and without.
  function moveTheOnlyChainOffPadC1(...padIds: string[]): unknown {
    registerMockObject("drum-rack", {
      path: livePath.track(0).device(0),
      type: "RackDevice",
      properties: {
        chains: children("chain-0"),
        can_have_drum_pads: 1,
        drum_pads: children(...padIds),
      },
    });
    registerMockObject("pad-36", {
      path: livePath.track(0).device(0).drumPad(36),
      type: "DrumPad",
      properties: { note: 36 },
    });
    writesThroughSets(
      registerMockObject("chain-0", {
        path: livePath.track(0).device(0).chain(0),
        type: "DrumChain",
        properties: { in_note: 36, devices: children() },
      }),
    );

    return updateDevice({ path: "t0/d0/pC1/c0", toPath: "t0/d0/pD1" });
  }

  it("derives the path when the pad the call named kept its object", () => {
    expect(moveTheOnlyChainOffPadC1("pad-36")).toStrictEqual({
      id: "chain-0",
      path: "t0/d0/pD1/c0",
    });
  });

  it("derives the path when the pad the call named is gone entirely", () => {
    expect(moveTheOnlyChainOffPadC1()).toStrictEqual({
      id: "chain-0",
      path: "t0/d0/pD1/c0",
    });
  });

  // A kit inside a pad has no pads of its own, so this rack is reachable only
  // through the outer pad.
  it("echoes both pad spellings down a nested kit", () => {
    registerMockObject("chain-0", {
      path: livePath.track(0).device(0).chain(0),
      type: "DrumChain",
      properties: { in_note: 36, devices: children("inner-rack") },
    });
    registerMockObject("inner-rack", {
      path: livePath.track(0).device(0).chain(0).device(0),
      type: "RackDevice",
      properties: {
        chains: children("inner-chain"),
        can_have_drum_pads: 1,
        drum_pads: [],
      },
    });
    registerMockObject("inner-chain", {
      path: livePath.track(0).device(0).chain(0).device(0).chain(0),
      type: "DrumChain",
      properties: { in_note: 38, devices: children("inner-dev") },
    });
    registerMockObject("inner-dev", {
      path: livePath.track(0).device(0).chain(0).device(0).chain(0).device(0),
      type: "PluginDevice",
    });

    expect(
      updateDevice({ path: "t0/d0/pC1/d0/pD1", mute: true }),
    ).toStrictEqual({ path: "t0/d0/pC1/d0/pD1", chainIds: ["inner-chain"] });
    expect(
      updateDevice({ path: "t0/d0/pC1/d0/pD1/d0", name: "Kick" }),
    ).toStrictEqual({ id: "inner-dev", path: "t0/d0/pC1/d0/pD1/d0" });
  });

  // The move really happens here: Live re-parents the device and the mock
  // re-paths it, so the result is named from where it actually landed. The
  // chain already holds a device, so /d0 is only right if the toPath's position
  // was honoured rather than appended past it.
  it("spells a moved device through the pad path the toPath named", () => {
    mockWorkingDeviceMoves();
    registerPlainDevice();

    expect(
      updateDevice({ path: "t1/d0", toPath: "t0/d0/pC1/c1/d0" }),
    ).toStrictEqual({
      id: "plain-dev",
      path: "t0/d0/pC1/c1/d0",
      detail: MOVED_OFF_TRACK,
    });

    // The device it displaced answers with the index it shifted to.
    expect(updateDevice({ id: "dev-2", focus: true })).toStrictEqual({
      id: "dev-2",
      path: "t0/d0/pC1/c1/d1",
    });
  });

  // Echoing "c+" back would make another chain when pasted.
  it("names a device moved to a new layer by the chain it made", () => {
    mockWorkingDeviceMoves();
    registerPlainDevice();
    writesThroughSets(
      registerMockObject("chain-3", {
        path: livePath.track(0).device(0).chain(3),
        type: "DrumChain",
        properties: { in_note: -1, devices: children() },
      }),
    );
    registerMockObject("drum-rack", {
      path: livePath.track(0).device(0),
      type: "RackDevice",
      properties: {
        chains: children("chain-0", "chain-1", "chain-2", "chain-3"),
        can_have_drum_pads: 1,
      },
      methods: { insert_chain: () => ["id", "chain-3"] },
    });

    expect(
      updateDevice({ path: "t1/d0", toPath: "t0/d0/pC1/c+" }),
    ).toStrictEqual({
      id: "plain-dev",
      path: "t0/d0/pC1/c2/d0",
      detail: MOVED_OFF_TRACK,
    });
  });
});

describe("writtenContainer", () => {
  it("has nothing to echo for an id-addressed target", () => {
    expect(writtenContainer(undefined)).toBeUndefined();
  });

  it("resolves a pad spelling to its first chain", () => {
    registerMockObject("kit", {
      path: livePath.track(0).device(0),
      type: "RackDevice",
      properties: { can_have_drum_pads: 1, chains: children("chain-0") },
    });
    registerMockObject("chain-0", {
      path: livePath.track(0).device(0).chain(0),
      type: "DrumChain",
      properties: { in_note: 36 },
    });

    const written = writtenContainer("t0/d0/pC1/c0");

    expect(written?.path).toBe("t0/d0/pC1");
    expect(written?.container()?.id).toBe("chain-0");
  });

  it("resolves to nothing for a spelling that is not a path", () => {
    mockNonExistentObjects();

    expect(writtenContainer("pC1/c0")?.container()).toBeNull();
  });
});
