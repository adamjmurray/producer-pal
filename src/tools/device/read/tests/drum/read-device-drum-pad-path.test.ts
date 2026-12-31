// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import { readOneDevice } from "../../read-device.ts";
import { setupDrumPadMocks } from "./read-device-drum-mocks.ts";

/** Simpler device props reused across tests */
const simplerDevice = {
  name: "Simpler",
  class_display_name: "Simpler",
  type: 1,
};

/** The C1 "Layer 1" DrumChain result (spread with a `devices` array per test). */
const LAYER1_CHAIN = {
  id: "chain-1",
  path: "t1/d0/pC1/c0",
  type: "drum-chain",
  name: "Layer 1",
  color: "#00FF00",
  mappedPitch: "C3",
  gainDb: 0,
  pan: 0,
};

/**
 * Setup drum pad mocks with a standard C1/Kick pad and optional chain/device config.
 * @param overrides - Optional pad property overrides and chain/device config
 * @param overrides.padExtra - Extra properties to merge into the pad-36 config
 * @param overrides.chainProperties - Chain properties keyed by chain ID
 * @param overrides.deviceProperties - Device properties keyed by device ID
 */
function setupKickPadMocks(
  overrides: {
    padExtra?: Record<string, unknown>;
    chainProperties?: Parameters<
      typeof setupDrumPadMocks
    >[0]["chainProperties"];
    deviceProperties?: Parameters<
      typeof setupDrumPadMocks
    >[0]["deviceProperties"];
  } = {},
) {
  setupDrumPadMocks({
    padIds: ["pad-36"],
    padProperties: {
      "pad-36": { note: 36, name: "Kick", ...overrides.padExtra },
    },
    chainProperties: overrides.chainProperties,
    deviceProperties: overrides.deviceProperties,
  });
}

/**
 * Setup the C1/Kick pad holding one chain ("Layer 1") that contains one Simpler
 * device, reachable at "t1/d0/pC1/c0/d0" (or "t1/d0/pC1/d0" via implicit chain).
 */
function setupKickPadWithChainDevice() {
  setupKickPadMocks({
    padExtra: { chainIds: ["chain-1"] },
    chainProperties: {
      "chain-1": { name: "Layer 1", deviceIds: ["device-1"] },
    },
    deviceProperties: { "device-1": simplerDevice },
  });
}

/**
 * Setup a rack whose only chain is the catch-all (in_note -1, Live's "All
 * Notes"). No drum_pads entry exists for it, so it is reachable only through
 * the rack's own chain list.
 */
function setupCatchAllChainMocks() {
  const rackPath = String(livePath.track(1).device(0));

  registerMockObject("drum-rack-1", {
    path: rackPath,
    type: "Device",
    properties: {
      class_display_name: "Drum Rack",
      type: 1,
      is_active: 1,
      can_have_chains: 1,
      can_have_drum_pads: 1,
      drum_pads: [],
      chains: children("catch-all"),
    },
  });
  registerMockObject("catch-all", {
    path: `${rackPath} chains 0`,
    type: "DrumChain",
    properties: {
      name: "All Notes",
      in_note: -1,
      out_note: 36,
      devices: children("device-1"),
    },
  });
  registerMockObject("device-1", {
    path: `${rackPath} chains 0 devices 0`,
    type: "Device",
    properties: {
      ...simplerDevice,
      is_active: 1,
      can_have_chains: 0,
      can_have_drum_pads: 0,
      devices: [],
    },
  });
}

/**
 * Assert a read result is the "device-1" Simpler instrument.
 * @param result - The readOneDevice result to check
 */
function expectSimplerDeviceResult(result: Record<string, unknown>) {
  expect(result.id).toBe("device-1");
  expect(result.type).toBe("instrument: Simpler");
}

describe("readOneDevice with drum pad path", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should read drum pad by path", () => {
    setupKickPadMocks();

    const result = readOneDevice({ path: "t1/d0/pC1", include: [] });

    expect(result).toStrictEqual({
      id: "pad-36",
      path: "t1/d0/pC1",
      name: "Kick",
      pitch: "C1",
      chainCount: 0,
    });
  });

  it("reports an all-digit drum pad name as a string", () => {
    setupDrumPadMocks({
      padIds: ["pad-36"],
      padProperties: { "pad-36": { note: 36, name: 5678 } },
    });

    const result = readOneDevice({ path: "t1/d0/pC1", include: [] });

    expect(result.name).toBe("5678");
  });

  // Live's two chain lists disagree once a pad holds layers: a copied-on layer
  // comes first in the rack's `chains` and last in the pad's. Every path
  // resolves against the rack's, so reading the pad's would hand back paths
  // that address the other layer.
  it("numbers a layered pad's chains the way its paths resolve", () => {
    const rackPath = String(livePath.track(1).device(0));

    registerMockObject("drum-rack-1", {
      path: rackPath,
      type: "Device",
      properties: {
        can_have_drum_pads: 1,
        drum_pads: children("pad-36"),
        chains: children("layer-a", "layer-b"),
      },
    });
    registerMockObject("pad-36", {
      path: `${rackPath} drum_pads 36`,
      type: "DrumPad",
      properties: {
        note: 36,
        name: "Multi",
        chains: children("layer-b", "layer-a"),
      },
    });

    for (const [index, id] of ["layer-a", "layer-b"].entries()) {
      registerMockObject(id, {
        path: `${rackPath} chains ${index}`,
        type: "DrumChain",
        properties: { name: id, in_note: 36, out_note: 36 },
      });
    }

    const result = readOneDevice({ path: "t1/d0/pC1", include: ["chains"] });
    const chains = result.chains as { id: string; path: string }[];

    expect(chains.map((c) => c.id)).toStrictEqual(["layer-a", "layer-b"]);
    expect(chains.map((c) => c.path)).toStrictEqual([
      "t1/d0/pC1/c0",
      "t1/d0/pC1/c1",
    ]);
    expect(readOneDevice({ path: "t1/d0/pC1/c1", include: [] }).id).toBe(
      "layer-b",
    );
  });

  it("should read muted drum pad", () => {
    setupKickPadMocks({ padExtra: { mute: 1 } });

    const result = readOneDevice({ path: "t1/d0/pC1", include: [] });

    expect(result.state).toBe("muted");
  });

  it("should read soloed drum pad", () => {
    setupKickPadMocks({ padExtra: { solo: 1 } });

    const result = readOneDevice({ path: "t1/d0/pC1", include: [] });

    expect(result.state).toBe("soloed");
  });

  it("should read drum pad with chains when includeChains is requested", () => {
    setupKickPadMocks({
      padExtra: { chainIds: ["chain-1"] },
      chainProperties: {
        "chain-1": {
          name: "Layer 1",
          color: 0xff0000,
          choke_group: 2,
          out_note: 48,
        },
      },
    });

    const result = readOneDevice({ path: "t1/d0/pC1", include: ["chains"] });

    const chains = result.chains as Record<string, unknown>[];

    expect(chains).toHaveLength(1);
    expect(chains[0]).toStrictEqual({
      id: "chain-1",
      path: "t1/d0/pC1/c0",
      type: "drum-chain",
      name: "Layer 1",
      color: "#FF0000",
      mappedPitch: "C2",
      chokeGroup: 2,
      gainDb: 0,
      pan: 0,
      devices: [],
    });
  });

  it("lists the chain's own trim when it is non-default", () => {
    setupKickPadMocks({
      padExtra: { chainIds: ["chain-1"] },
      chainProperties: { "chain-1": { name: "Layer 1", out_note: 48 } },
    });

    const mixerPath = `${livePath.track(1).device(0)} chains 0 mixer_device`;

    registerMockObject("mixer-1", { path: mixerPath });
    registerMockObject("volume-1", {
      path: `${mixerPath} volume`,
      properties: { display_value: -15 },
    });
    registerMockObject("panning-1", {
      path: `${mixerPath} panning`,
      properties: { value: 0.25 },
    });

    const result = readOneDevice({ path: "t1/d0/pC1", include: ["chains"] });
    const chains = result.chains as Record<string, unknown>[];

    expect(chains[0]).toStrictEqual({
      id: "chain-1",
      path: "t1/d0/pC1/c0",
      type: "drum-chain",
      name: "Layer 1",
      mappedPitch: "C2",
      gainDb: -15,
      pan: 0.25,
      devices: [],
    });
  });

  it("names a drum chain's sends after the rack's return chains", () => {
    // The send names come from walking up the chain path to its rack. A drum
    // chain sits at "<rack> chains N", so that walk only lands on the rack when
    // the path is right — the reason this test exists.
    setupDrumPadMocks({
      padIds: ["pad-36"],
      padProperties: { "pad-36": { note: 36, chainIds: ["chain-1"] } },
      chainProperties: { "chain-1": { name: "Layer 1", out_note: 48 } },
      returnChainNames: ["A Reverb", "B Delay"],
    });

    const mixerPath = `${livePath.track(1).device(0)} chains 0 mixer_device`;

    registerMockObject("mixer-1", {
      path: mixerPath,
      properties: { sends: children("send-0", "send-1") },
    });
    registerMockObject("send-0", { properties: { value: 0 } });
    registerMockObject("send-1", {
      properties: { value: 0.5, display_value: -9 },
    });

    const result = readOneDevice({ path: "t1/d0/pC1", include: ["chains"] });
    const chains = result.chains as Record<string, unknown>[];

    // Only the send that is turned up is listed, named after return chain B,
    // with its id so the read can be handed straight back as a `sends` entry.
    expect(chains[0]!.sends).toStrictEqual([
      { return: "B Delay", returnId: "return-chain-1", gainDb: -9 },
    ]);
  });

  it("should read drum pad with chains containing devices", () => {
    setupKickPadMocks({
      padExtra: { chainIds: ["chain-1"] },
      chainProperties: {
        "chain-1": {
          name: "Layer 1",
          color: 0xff0000,
          out_note: 48,
          deviceIds: ["device-1"],
        },
      },
      deviceProperties: { "device-1": simplerDevice },
    });

    const result = readOneDevice({ path: "t1/d0/pC1", include: ["chains"] });

    const chains = result.chains as Array<Record<string, unknown>>;

    expect(chains).toHaveLength(1);
    const devices = chains[0]!.devices as Array<Record<string, unknown>>;

    expect(devices).toHaveLength(1);
    expect(devices[0]).toStrictEqual({
      id: "device-1",
      path: "t1/d0/pC1/c0/d0",
      type: "instrument: Simpler",
    });
  });

  it("should read drum pad chain by path", () => {
    setupKickPadMocks({
      padExtra: { chainIds: ["chain-1"] },
      chainProperties: {
        "chain-1": { name: "Layer 1", color: 0x00ff00, out_note: 60 },
      },
    });

    const result = readOneDevice({ path: "t1/d0/pC1/c0" });

    expect(result).toStrictEqual({ ...LAYER1_CHAIN, devices: [] });
  });

  it("should read drum pad chain with devices", () => {
    setupKickPadMocks({
      padExtra: { chainIds: ["chain-1"] },
      chainProperties: {
        "chain-1": {
          name: "Layer 1",
          color: 0x00ff00,
          out_note: 60,
          deviceIds: ["device-1"],
        },
      },
      deviceProperties: { "device-1": simplerDevice },
    });

    const result = readOneDevice({ path: "t1/d0/pC1/c0" });

    expect(result).toStrictEqual({
      ...LAYER1_CHAIN,
      devices: [
        {
          id: "device-1",
          path: "t1/d0/pC1/c0/d0",
          type: "instrument: Simpler",
        },
      ],
    });
  });

  it("should throw error when drum pad not found", () => {
    setupKickPadMocks(); // C1, not C3

    expect(() => readOneDevice({ path: "t1/d0/pC3" })).toThrow(
      "Drum pad C3 not found",
    );
  });

  it("should throw error for invalid drum pad note name", () => {
    setupKickPadMocks();

    expect(() => readOneDevice({ path: "t1/d0/pXYZ" })).toThrow(
      /"pXYZ" names no drum pad/,
    );
  });

  // The catch-all is a chain with in_note -1, not a drum_pads entry, so there
  // is no DrumPad here to describe.
  it("should report the catch-all pad as not found", () => {
    setupKickPadMocks();

    expect(() => readOneDevice({ path: "t1/d0/p*" })).toThrow(
      "Drum pad * not found",
    );
  });

  // Same rack, but a chain does route to the catch-all: there is a pad to
  // describe, just no DrumPad object to give it an id or a mute/solo state.
  it("reads the catch-all pad when a chain routes to it", () => {
    setupCatchAllChainMocks();

    expect(readOneDevice({ path: "t1/d0/p*", include: [] })).toStrictEqual({
      path: "t1/d0/p*",
      name: "All Notes",
      pitch: "*",
      chainCount: 1,
    });
  });

  it("carries the catch-all pad's chains when chains were asked for", () => {
    setupCatchAllChainMocks();

    const pad = readOneDevice({ path: "t1/d0/p*", include: ["chains"] });
    const chains = pad.chains as { id: string; path: string }[];

    expect(chains).toHaveLength(1);
    expect(chains[0]?.id).toBe("catch-all");
    expect(chains[0]?.path).toBe("t1/d0/p*/c0");
    // The chains replace the count a chainless read reports.
    expect(pad.chainCount).toBeUndefined();
  });

  // read-device prints `p*/cN` for a catch-all chain, so it has to read one
  // back. There is no pad to resolve through — the chains come off the rack.
  it("reads back the catch-all chain path it prints", () => {
    setupCatchAllChainMocks();

    const rack = readOneDevice({
      path: "t1/d0",
      include: ["drum-pads", "chains"],
    });
    const pads = rack.drumPads as {
      pitch: string;
      chains: { path: string }[];
    }[];

    expect(pads[0]?.pitch).toBe("*");
    expect(pads[0]?.chains.map((c) => c.path)).toStrictEqual(["t1/d0/p*/c0"]);

    const chain = readOneDevice({ path: "t1/d0/p*/c0", include: [] });

    expect(chain.id).toBe("catch-all");
    expect(chain.path).toBe("t1/d0/p*/c0");
  });

  it("reads a device inside the catch-all chain", () => {
    setupCatchAllChainMocks();

    expectSimplerDeviceResult(readOneDevice({ path: "t1/d0/p*/d0" }));
    expectSimplerDeviceResult(readOneDevice({ path: "t1/d0/p*/c0/d0" }));
  });

  it("rejects a chain index past the catch-all's chains", () => {
    setupCatchAllChainMocks();

    expect(() => readOneDevice({ path: "t1/d0/p*/c1" })).toThrow(
      "Invalid chain index in path: t1/d0/p*/c1",
    );
  });

  // A rack with no catch-all chain has nothing for the path to name.
  it("reports the catch-all as not found when no chain routes to it", () => {
    setupKickPadMocks();

    expect(() => readOneDevice({ path: "t1/d0/p*/c0" })).toThrow(
      "Drum pad * not found",
    );
  });

  it("should throw error for invalid chain index in drum pad", () => {
    setupKickPadMocks({ padExtra: { chainIds: [] } });

    expect(() => readOneDevice({ path: "t1/d0/pC1/c5" })).toThrow(
      "Invalid chain index in path: t1/d0/pC1/c5",
    );
  });

  it("should throw for a chain index equal to the chain count (boundary)", () => {
    // One chain (index 0); "c1" is one past the end. Pins the `>=` bound: a `>`
    // mutant would fall through to an assertDefined error instead.
    setupKickPadMocks({ padExtra: { chainIds: ["chain-1"] } });

    expect(() => readOneDevice({ path: "t1/d0/pC1/c1" })).toThrow(
      "Invalid chain index in path: t1/d0/pC1/c1",
    );
  });

  it("should throw for a non-numeric chain segment", () => {
    // Segments past a drum pad are still segments: the grammar rejects "cX"
    // before any of this resolves against the rack.
    setupKickPadMocks({ padExtra: { chainIds: ["chain-1"] } });

    expect(() => readOneDevice({ path: "t1/d0/pC1/cX" })).toThrow(
      'invalid path "t1/d0/pC1/cX" - "cX" is not a device, chain, or drum pad',
    );
  });

  it("should read device inside drum pad chain", () => {
    setupKickPadWithChainDevice();

    const result = readOneDevice({ path: "t1/d0/pC1/c0/d0" });

    expectSimplerDeviceResult(result);
  });

  it("should read device inside drum pad with implicit chain (pC1/d0)", () => {
    setupKickPadWithChainDevice();

    // "pC1/d0" omits the chain segment; chain 0 is implied (== "pC1/c0/d0"),
    // matching the write-side pad-property shortcut.
    const result = readOneDevice({ path: "t1/d0/pC1/d0" });

    expectSimplerDeviceResult(result);
  });

  it("should throw error for invalid device index in drum pad chain", () => {
    setupKickPadMocks({
      padExtra: { chainIds: ["chain-1"] },
      chainProperties: { "chain-1": { name: "Layer 1", deviceIds: [] } },
    });

    expect(() => readOneDevice({ path: "t1/d0/pC1/c0/d5" })).toThrow(
      "Invalid device index in path: t1/d0/pC1/c0/d5",
    );
  });

  it("should throw for a device index equal to the device count (boundary)", () => {
    // One device (index 0); "d1" is one past the end (pins the `>=` bound).
    setupKickPadWithChainDevice();

    expect(() => readOneDevice({ path: "t1/d0/pC1/c0/d1" })).toThrow(
      "Invalid device index in path: t1/d0/pC1/c0/d1",
    );
  });

  it("should throw for a non-numeric device segment", () => {
    setupKickPadWithChainDevice();

    expect(() => readOneDevice({ path: "t1/d0/pC1/c0/dX" })).toThrow(
      'invalid path "t1/d0/pC1/c0/dX" - "dX" is not a device, chain, or drum pad',
    );
  });
});

/**
 * Setup a Drum Rack whose C1 pad holds another Drum Rack. Live gives a rack
 * nested inside a drum pad no pads of its own, only chains grouped by in_note —
 * so its C3 "pad" has no id, and its path is the only handle on it.
 */
function setupPadlessNestedRackMocks() {
  const rackPath = String(livePath.track(1).device(0));
  const outerChain = `${rackPath} chains 0`;
  const subRack = `${outerChain} devices 0`;

  registerMockObject("drum-rack-1", {
    path: rackPath,
    type: "Device",
    properties: {
      class_display_name: "Drum Rack",
      type: 1,
      is_active: 1,
      can_have_chains: 1,
      can_have_drum_pads: 1,
      drum_pads: children("pad-36"),
      chains: children("chain-1"),
    },
  });
  registerMockObject("pad-36", {
    path: `${rackPath} drum_pads 36`,
    type: "DrumPad",
    properties: { note: 36, name: "Sub Kit", chains: children("chain-1") },
  });
  registerMockObject("chain-1", {
    path: outerChain,
    type: "DrumChain",
    properties: {
      name: "Sub Kit",
      in_note: 36,
      out_note: 36,
      devices: children("sub-rack"),
    },
  });
  registerMockObject("sub-rack", {
    path: subRack,
    type: "Device",
    properties: {
      class_display_name: "Drum Rack",
      type: 1,
      is_active: 1,
      can_have_chains: 1,
      can_have_drum_pads: 1,
      drum_pads: [],
      chains: children("sub-chain"),
    },
  });
  registerMockObject("sub-chain", {
    path: `${subRack} chains 0`,
    type: "DrumChain",
    properties: { name: "Hat", in_note: 60, out_note: 60, devices: [] },
  });
}

// The drumPads list is how a model finds out what pads exist, so it has to name
// the path each pad answers to — the pads of a nested rack have no id, and the
// path is then the only handle on them.
describe("readOneDevice drumPads list", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("names the path of every pad it lists", () => {
    setupCatchAllChainMocks();

    const rack = readOneDevice({ path: "t1/d0", include: ["drum-pads"] });

    expect(rack.drumPads).toStrictEqual([
      {
        path: "t1/d0/p*",
        name: "All Notes",
        pitch: "*",
        chainCount: 1,
      },
    ]);
  });

  it("names the path alongside the id of a pad the rack backs", () => {
    setupKickPadMocks({ padExtra: { chainIds: ["chain-1"] } });
    registerMockObject("drum-rack-1", {
      path: String(livePath.track(1).device(0)),
      type: "Device",
      properties: {
        class_display_name: "Drum Rack",
        type: 1,
        is_active: 1,
        can_have_chains: 1,
        can_have_drum_pads: 1,
        drum_pads: children("pad-36"),
        chains: children("chain-1"),
      },
    });

    const rack = readOneDevice({ path: "t1/d0", include: ["drum-pads"] });

    expect(rack.drumPads).toStrictEqual([
      {
        id: "pad-36",
        path: "t1/d0/pC1",
        name: "Chain",
        pitch: "C1",
        chainCount: 1,
        hasInstrument: false,
      },
    ]);
  });

  // Both routes to a pad the rack has no DrumPad for build from the same
  // chains, so the pad reads the same whichever way it was reached.
  it("matches the pad read for a muted, silent catch-all", () => {
    setupCatchAllChainMocks();
    registerMockObject("catch-all", {
      path: `${livePath.track(1).device(0)} chains 0`,
      type: "DrumChain",
      properties: {
        name: "All Notes",
        in_note: -1,
        out_note: 36,
        mute: 1,
        devices: [],
      },
    });

    const pad = readOneDevice({ path: "t1/d0/p*", include: [] });

    expect(pad).toStrictEqual({
      path: "t1/d0/p*",
      name: "All Notes",
      pitch: "*",
      chainCount: 1,
      state: "muted",
      hasInstrument: false,
    });
    expect(
      readOneDevice({ path: "t1/d0", include: ["drum-pads"] }).drumPads,
    ).toStrictEqual([pad]);
  });

  it("names the path of a nested rack's pad, which has no id", () => {
    setupPadlessNestedRackMocks();

    const subRack = readOneDevice({
      path: "t1/d0/pC1/c0/d0",
      include: ["drum-pads"],
    });

    expect(subRack.drumPads).toStrictEqual([
      {
        path: "t1/d0/pC1/c0/d0/pC3",
        name: "Hat",
        pitch: "C3",
        chainCount: 1,
        hasInstrument: false,
      },
    ]);
  });

  // A nested rack's pad is reachable by path only, so the path the list prints
  // has to resolve to the whole pad, as the chain-index spelling does.
  it.each(["t1/d0/pC1/c0/d0/pC3", "t1/d0/pC1/d0/pC3", "t1/d0/c0/d0/pC3"])(
    "reads every layer of a nested pad at %s",
    (path) => {
      setupPadlessNestedRackMocks();
      registerMockObject("sub-rack", {
        path: `${livePath.track(1).device(0).chain(0).device(0)}`,
        properties: {
          can_have_drum_pads: 1,
          drum_pads: [],
          chains: children("sub-chain", "sub-chain-2"),
        },
      });
      registerMockObject("sub-chain-2", {
        path: livePath.track(1).device(0).chain(0).device(0).chain(1),
        type: "DrumChain",
        properties: { name: "Ride", in_note: 60, out_note: 60, devices: [] },
      });

      const pad = readOneDevice({ path, include: ["chains"] });

      expect(pad.id).toBeUndefined();
      expect(pad.path).toBe(path);
      expect(pad.chains).toStrictEqual([
        expect.objectContaining({ id: "sub-chain", path: `${path}/c0` }),
        expect.objectContaining({ id: "sub-chain-2", path: `${path}/c1` }),
      ]);
    },
  );

  it("refuses a nested pad with no chains", () => {
    setupPadlessNestedRackMocks();

    expect(() => readOneDevice({ path: "t1/d0/pC1/c0/d0/pD3" })).toThrow(
      "Invalid path: t1/d0/pC1/c0/d0/pD3",
    );
  });
});
