// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  type RegisteredMockObject,
  children,
  livePath,
  mockNonExistentObjects,
  registerMockObject,
  updateDevice,
  writesThroughSets,
} from "../update-device-test-helpers.ts";
import { capturedWarnings } from "#src/shared/max/v8-warning-capture.ts";

describe("updateDevice - moving a drum chain", () => {
  let chain0: RegisteredMockObject;
  let chain1: RegisteredMockObject;
  let chain2: RegisteredMockObject;
  let pad36: RegisteredMockObject;

  beforeEach(() => {
    // Mock drum rack structure
    // Track 0 has a drum rack at device 0
    // The drum rack has chains with different in_note values
    registerMockObject("drumrack-id", {
      path: livePath.track(0).device(0),
      type: "RackDevice",
      properties: {
        can_have_drum_pads: 1,
        chains: children("chain-0", "chain-1", "chain-2"),
        drum_pads: children("pad-36", "pad-38", "pad-40"),
      },
    });

    pad36 = registerMockObject("pad-36", {
      path: livePath.track(0).device(0).drumPad(36),
      type: "DrumPad",
      properties: { note: 36 },
    });
    registerMockObject("pad-38", {
      path: livePath.track(0).device(0).drumPad(38),
      type: "DrumPad",
      properties: { note: 38 },
    });

    registerMockObject("pad-40", {
      path: livePath.track(0).device(0).drumPad(40),
      type: "DrumPad",
      properties: { note: 40 },
    });

    // Chain in_note values: chain-0 and chain-1 are on C1 (36), chain-2 is on D1 (38)
    chain0 = registerMockObject("chain-0", {
      path: livePath.track(0).device(0).chain(0),
      type: "DrumChain",
      properties: { in_note: 36 },
    });

    chain1 = registerMockObject("chain-1", {
      path: livePath.track(0).device(0).chain(1),
      type: "DrumChain",
      properties: { in_note: 36 },
    });

    chain2 = registerMockObject("chain-2", {
      path: livePath.track(0).device(0).chain(2),
      type: "DrumChain",
      properties: { in_note: 38 },
    });

    // A retarget is a write to in_note, and in_note is what a chain's pad path
    // is derived from — so a mock that swallowed the write would report the
    // chain still on the pad it just left.
    for (const chain of [chain0, chain1, chain2]) {
      writesThroughSets(chain);
    }
  });

  // What a pad entry holding C1's two chains reports, wherever they are.
  const padC1ChainsOn = (id: string, path: string): object => ({
    id,
    path,
    chainIds: ["chain-0", "chain-1"],
  });

  // Asks C1 to move to toPath and checks the move was refused: the move was
  // the whole call, so the lone pad throws and neither chain is re-mapped.
  function expectPadMoveRefused(toPath: string): void {
    expect(() => updateDevice({ path: "t0/d0/pC1", toPath })).toThrow(
      "does not name a pad in this rack",
    );

    expect(capturedWarnings()).toStrictEqual([]);
    expect(chain0.set).not.toHaveBeenCalledWith("in_note", expect.anything());
    expect(chain1.set).not.toHaveBeenCalledWith("in_note", expect.anything());
  }

  it("should move a single drum chain to a different pad", () => {
    const result = updateDevice({
      path: "t0/d0/pC1/c0",
      toPath: "t0/d0/pD1",
    });

    // Should set in_note to 38 (D1)
    expect(chain0.set).toHaveBeenCalledWith("in_note", 38);
    // An explicit chain path (pC1/c0) moves ONLY that chain, not the whole pad,
    // so the sibling chain on the same in_note is untouched.
    expect(chain1.set).not.toHaveBeenCalled();
    // Named through the pad it left, reported on the pad it reached: the path
    // the call addressed it by is stale the moment the retarget lands, so the
    // result re-derives it. Rack order puts it ahead of pD1's other chain.
    expect(result).toStrictEqual({
      id: "chain-0",
      path: "t0/d0/pD1/c0",
      detail:
        "layered onto the pad, which now holds 2 layers: " +
        "t0/d0/pD1/c0 (this move), t0/d0/pD1/c1",
    });
  });

  it("should resolve a sharp-accidental target pad note", () => {
    // "pF#1" exercises the [#b]? branch of the drum-pad-note regex; F#1 = 42.
    updateDevice({ path: "t0/d0/pC1/c0", toPath: "t0/d0/pF#1" });

    expect(chain0.set).toHaveBeenCalledWith("in_note", 42);
  });

  it("should resolve every pad note the path grammar accepts", () => {
    // One parser for pad notes: a lowercase letter or a negative octave that
    // names a pad everywhere else names one here too. "c-2" is MIDI note 0.
    updateDevice({ path: "t0/d0/pC1/c0", toPath: "t0/d0/pc-2" });

    expect(chain0.set).toHaveBeenCalledWith("in_note", 0);
  });

  it("should refuse a move to the catch-all pad", () => {
    // "p*" is in_note -1, and Live clamps a drum chain's in_note to 0-127, so
    // the set is silently refused. Reporting the no-op as a move is the bug.
    expect(() =>
      updateDevice({ path: "t0/d0/pC1/c0", toPath: "t0/d0/p*" }),
    ).toThrow('cannot move a drum chain to the catch-all pad "t0/d0/p*"');

    expect(chain0.set).not.toHaveBeenCalledWith("in_note", expect.anything());
    expect(capturedWarnings()).toStrictEqual([]);
  });

  it("should move all chains in a drum pad when using pad path", () => {
    const result = updateDevice({
      path: "t0/d0/pC1",
      toPath: "t0/d0/pE1",
    });

    // Should set in_note to 40 (E1) on both chains with in_note=36
    expect(chain0.set).toHaveBeenCalledWith("in_note", 40);
    expect(chain1.set).toHaveBeenCalledWith("in_note", 40);
    // chain-2 has in_note=38 (D1), should not be affected
    expect(chain2.set).not.toHaveBeenCalledWith("in_note", expect.anything());
    // The pad the chains landed on, not the one they left.
    expect(result).toStrictEqual(padC1ChainsOn("pad-40", "t0/d0/pE1"));
  });

  // Every pad resolves before the first move: resolved afterwards, pD1 would
  // hold C1's chains too and send all three on to E1.
  it("moves each pad's own chains when one pad moves onto the next", () => {
    updateDevice({
      path: "t0/d0/pC1,t0/d0/pD1",
      toPath: "t0/d0/pD1,t0/d0/pE1",
    });

    expect(chain0.set).toHaveBeenCalledExactlyOnceWith("in_note", 38);
    expect(chain1.set).toHaveBeenCalledExactlyOnceWith("in_note", 38);
    expect(chain2.set).toHaveBeenCalledExactlyOnceWith("in_note", 40);
  });

  // D1's chain moves on in the same call, so nothing ends up layered.
  it.each([
    ["a pad", "t0/d0/pC1,t0/d0/pD1"],
    ["a chain", "t0/d0/pC1/c0,t0/d0/pD1/c0"],
  ])(
    "says nothing layers when %s moves onto a pad that moves on",
    (_case, path) => {
      const result = updateDevice({ path, toPath: "t0/d0/pD1,t0/d0/pE1" });

      expect(chain0.set).toHaveBeenCalledWith("in_note", 38);
      expect(chain2.set).toHaveBeenCalledExactlyOnceWith("in_note", 40);
      expect(JSON.stringify(result)).not.toContain("layers");
    },
  );

  // D1's chain was to move on, but didn't, so the first move did layer.
  it.each<[string, string, { deadline?: number }]>([
    ["is refused", "t0/d0/pD1,t0/d0/p*", {}],
    ["names another rack", "t0/d0/pD1,t9/d0/pE1", {}],
    ["runs out of time", "t0/d0/pD1,t0/d0/pE1", { deadline: 1 }],
  ])("says the move layers when the move on %s", (_case, toPath, ctx) => {
    if (ctx.deadline != null) {
      const now = vi.spyOn(Date, "now").mockReturnValue(0);

      // The deadline passes once the first move lands.
      chain0.set.mockImplementation((property: string, value: unknown) => {
        chain0.properties[property] = value;
        now.mockReturnValue(2);
      });
    }

    const result = updateDevice(
      { path: "t0/d0/pC1/c0,t0/d0/pD1/c0", toPath },
      ctx,
    );

    expect(chain2.properties.in_note).toBe(38);
    expect((result as unknown[])[0]).toStrictEqual(
      expect.objectContaining({
        detail: expect.stringContaining(
          "layered onto the pad, which now holds 2 layers: t0/d0/pD1/c0 (this move)",
        ),
      }),
    );
  });

  // A pad is named by its note, so an earlier pad move leaves a bare pad
  // destination meaning the same pad.
  it("swaps two pads", () => {
    const result = updateDevice({
      path: "t0/d0/pC1,t0/d0/pD1",
      toPath: "t0/d0/pD1,t0/d0/pC1",
    });

    expect(chain0.set).toHaveBeenCalledExactlyOnceWith("in_note", 38);
    expect(chain1.set).toHaveBeenCalledExactlyOnceWith("in_note", 38);
    expect(chain2.set).toHaveBeenCalledExactlyOnceWith("in_note", 36);
    // Each entry names the pad its chains are on now.
    expect(result).toStrictEqual([
      padC1ChainsOn("pad-38", "t0/d0/pD1"),
      { id: "pad-36", path: "t0/d0/pC1", chainIds: ["chain-2"] },
    ]);
  });

  it("rotates three pads", () => {
    const chain3 = registerMockObject("chain-3", {
      path: livePath.track(0).device(0).chain(3),
      type: "DrumChain",
      properties: { in_note: 40 },
    });

    writesThroughSets(chain3);
    registerMockObject("drumrack-id", {
      path: livePath.track(0).device(0),
      type: "RackDevice",
      properties: {
        can_have_drum_pads: 1,
        chains: children("chain-0", "chain-1", "chain-2", "chain-3"),
        drum_pads: children("pad-36", "pad-38", "pad-40"),
      },
    });

    const result = updateDevice({
      path: "t0/d0/pC1,t0/d0/pD1,t0/d0/pE1",
      toPath: "t0/d0/pD1,t0/d0/pE1,t0/d0/pC1",
    });

    expect(chain0.set).toHaveBeenCalledExactlyOnceWith("in_note", 38);
    expect(chain2.set).toHaveBeenCalledExactlyOnceWith("in_note", 40);
    expect(chain3.set).toHaveBeenCalledExactlyOnceWith("in_note", 36);
    expect(JSON.stringify(result)).not.toContain("layers");
  });

  it("still refuses a pad move spelled through a pad an earlier move changed", () => {
    expect(() =>
      updateDevice({
        path: "t0/d0/pC1,t0/d0/pD1",
        toPath: "t0/d0/pD1,t0/d0/pC1/c0",
      }),
    ).toThrow('toPath entry "t0/d0/pC1/c0" is spelled through "t0/d0/pC1"');
    expect(chain0.set).not.toHaveBeenCalled();
  });

  it("still refuses a pad move to a bare pad when an earlier move renumbers the rack's track", () => {
    registerMockObject("track-1", { path: livePath.track(1), type: "Track" });
    registerMockObject("fx", {
      path: livePath.track(0).device(1),
      type: "Device",
    });

    expect(() =>
      updateDevice({ path: "t0/d1,t0/d0/pC1", toPath: "t1,t0/d0/pD1" }),
    ).toThrow('toPath entry "t0/d0/pD1" is spelled through "t0"');
    expect(chain0.set).not.toHaveBeenCalled();
  });

  it("still refuses a pad move to a nested rack's pad under a pad an earlier move changed", () => {
    registerMockObject("nested-kit", {
      path: livePath.track(0).device(0).chain(0).device(0),
      type: "RackDevice",
      properties: { can_have_drum_pads: 1, chains: children() },
    });
    chain0.properties.devices = children("nested-kit");

    expect(() =>
      updateDevice({
        path: "t0/d0/pC1,t0/d0/pD1",
        toPath: "t0/d0/pD1,t0/d0/pC1/d0/pB1",
      }),
    ).toThrow('toPath entry "t0/d0/pC1/d0/pB1" is spelled through "t0/d0/pC1"');
    expect(chain0.set).not.toHaveBeenCalled();
  });

  // A drum chain moved to another pad renumbers both pads' layers.
  it.each([
    [
      "the pad it lands on",
      "t0/d0/pD1/c0/d+",
      "t0/d0/pD1",
      'the move to "t0/d0/pD1"',
    ],
    [
      "the pad it leaves",
      "t0/d0/pC1/c0/d+",
      "t0/d0/pC1",
      "the move of id chain-0",
    ],
    // A bare pad means its first layer.
    ["the pad, bare", "t0/d0/pD1/d+", "t0/d0/pD1", 'the move to "t0/d0/pD1"'],
    [
      "the pad it leaves, bare",
      "t0/d0/pC1/d+",
      "t0/d0/pC1",
      "the move of id chain-0",
    ],
  ])("refuses a later toPath spelled through %s", (_case, later, pad, by) => {
    registerMockObject("dev", { path: livePath.track(1).device(0) });

    expect(() =>
      updateDevice({ id: "chain-0,dev", toPath: `t0/d0/pD1,${later}` }),
    ).toThrow(
      `toPath entry "${later}" is spelled through "${pad}", which ${by} renumbers.`,
    );
    expect(chain0.set).not.toHaveBeenCalled();
  });

  it("lets a later layer move to another pad through", () => {
    updateDevice({
      path: "t0/d0/pC1/c0,t0/d0/pC1/c1",
      toPath: "t0/d0/pD1,t0/d0/pE1",
    });

    expect(chain0.set).toHaveBeenCalledWith("in_note", 38);
    expect(chain1.set).toHaveBeenCalledWith("in_note", 40);
  });

  // Live layers rather than replaces, so the destination ends up playing both
  // the sound that was there and the one that arrived.
  it("says on the pad's entry that a move onto an occupied pad layers", () => {
    const result = updateDevice({ path: "t0/d0/pC1", toPath: "t0/d0/pD1" });

    // The move still happens — the reason is what the caller was missing.
    expect(chain0.set).toHaveBeenCalledWith("in_note", 38);
    expect(chain1.set).toHaveBeenCalledWith("in_note", 38);
    expect(result).toStrictEqual({
      ...padC1ChainsOn("pad-38", "t0/d0/pD1"),
      detail:
        "layered onto the pad, which now holds 3 layers: t0/d0/pD1/c0 (this " +
        "move), t0/d0/pD1/c1 (this move), t0/d0/pD1/c2",
    });
  });

  it("stays quiet moving onto an empty pad", () => {
    const result = updateDevice({ path: "t0/d0/pC1", toPath: "t0/d0/pE1" });

    expect(result).toStrictEqual(padC1ChainsOn("pad-40", "t0/d0/pE1"));
  });

  // The first onto an empty pad had nothing to layer with; the second had it.
  it.each([
    ["empty", "t0/d0/pC1,t0/d0/pD1", "t0/d0/pE1", [false, true]],
    ["occupied", "t0/d0/pC1/c0,t0/d0/pC1/c1", "t0/d0/pD1", [true, true]],
  ])(
    "says each of two moves onto an %s pad layers with what was there",
    (_case, path, to, layers) => {
      const result = updateDevice({ path, toPath: `${to},${to}` }) as unknown[];

      expect(
        result.map((entry) =>
          JSON.stringify(entry).includes("now holds 3 layers"),
        ),
      ).toStrictEqual(layers);
    },
  );

  // A pad that is already where it is asked to go has nothing to layer onto.
  it("stays quiet moving a pad onto itself", () => {
    const result = updateDevice({ path: "t0/d0/pC1", toPath: "t0/d0/pC1" });

    expect(result).toStrictEqual(padC1ChainsOn("pad-36", "t0/d0/pC1"));
  });

  it("should refuse a toPath that is not a drum pad path", () => {
    expect(() => updateDevice({ path: "t0/d0/pC1/c0", toPath: "t1" })).toThrow(
      'toPath "t1" is not a drum pad path',
    );

    expect(chain0.set).not.toHaveBeenCalledWith("in_note", expect.anything());
    expect(capturedWarnings()).toStrictEqual([]);
  });

  it("should refuse a toPath naming a different rack", () => {
    // A pad move is an in_note re-map inside one rack. Honoring only the note
    // would land the pad on D1 of the SOURCE rack and report success.
    expectPadMoveRefused("t1/d0/pD1");
  });

  // A chain of a pad in this rack names that pad — the move is an in_note
  // re-map, and "t0/d0/pD1/c0" is the spelling read-device prints for a layered
  // pad's chains.
  it("moves to a pad named by one of its chains", () => {
    updateDevice({ path: "t0/d0/pC1/c0", toPath: "t0/d0/pD1/c0" });

    expect(chain0.set).toHaveBeenCalledWith("in_note", 38);
    expect(capturedWarnings()).not.toContainEqual(
      expect.stringContaining("does not name a pad in this rack"),
    );
  });

  it("should refuse a toPath whose nested rack is not there", () => {
    // The trailing "/d0/pE1" says the pad meant is in a rack under D1, and no
    // such rack exists. Honoring the first pad name instead lands C1 on D1 of
    // this rack and reports it as the move they asked for.
    expectPadMoveRefused("t0/d0/pD1/d0/pE1");
  });

  it("should refuse a toPath nesting under the pad being moved", () => {
    // Reading the first pad here makes the move a no-op reported as a success.
    expectPadMoveRefused("t0/d0/pC1/d0/pD1");
  });

  it("should refuse a toPath whose track does not exist", () => {
    expectPadMoveRefused("t99/d0/pB1");
  });

  it("says on the entry that the Producer Pal device did not move", () => {
    registerMockObject("this_device", { path: livePath.track(0).device(1) });

    const device = registerMockObject("123", {
      path: livePath.track(0).device(1),
      type: "PluginDevice",
    });

    // The rest of the update still lands — only the move is refused.
    const result = updateDevice({ id: "123", toPath: "t1/d0", name: "X" });

    expect(device.set).toHaveBeenCalledWith("name", "X");
    expect(result).toStrictEqual({
      id: "123",
      path: "t0/d1",
      detail: "the Producer Pal device cannot be moved",
    });
    expect(capturedWarnings()).toStrictEqual([]);
  });

  it("should refuse moving a regular Chain to a drum pad", () => {
    const chain = registerMockObject("123", { type: "Chain" });

    expect(() => updateDevice({ id: "123", toPath: "t0/d0/pD1" })).toThrow(
      "a chain cannot be moved; move its devices instead",
    );

    expect(chain.set).not.toHaveBeenCalledWith("in_note", expect.anything());
    expect(capturedWarnings()).toStrictEqual([]);
  });

  // read-device hands out drumPads[].id, so writing one back has to do what
  // the pad's own path does — otherwise most of what it reports is read-only
  // through the handle it advertises.
  describe("addressed by DrumPad id", () => {
    it("moves the whole pad, the way the pad path does", () => {
      const result = updateDevice({ id: "pad-36", toPath: "t0/d0/pE1" });

      expect(chain0.set).toHaveBeenCalledWith("in_note", 40);
      expect(chain1.set).toHaveBeenCalledWith("in_note", 40);
      expect(result).toStrictEqual(padC1ChainsOn("pad-40", "t0/d0/pE1"));
    });

    it("writes the pad-wide properties to every layer", () => {
      const result = updateDevice({
        id: "pad-36",
        chokeGroup: 3,
        mappedPitch: "C3",
      });

      for (const chain of [chain0, chain1]) {
        expect(chain.set).toHaveBeenCalledWith("choke_group", 3);
        expect(chain.set).toHaveBeenCalledWith("out_note", 60);
      }

      expect(result).toStrictEqual({
        id: "pad-36",
        path: "t0/d0/pC1",
        chainIds: ["chain-0", "chain-1"],
      });
    });

    it("still mutes through the DrumPad itself", () => {
      updateDevice({ id: "pad-36", mute: true });

      expect(pad36.set).toHaveBeenCalledWith("mute", 1);
      expect(chain0.set).not.toHaveBeenCalledWith("mute", expect.anything());
    });

    it("skips the per-layer settings on a stacked pad and names the paths", () => {
      // gainDb was the whole call, so nothing landed on the pad.
      expect(() => updateDevice({ id: "pad-36", gainDb: -6 })).toThrow(
        "Set them on t0/d0/pC1/c0, t0/d0/pC1/c1.",
      );

      expect(capturedWarnings()).toStrictEqual([]);
    });

    it("applies a per-layer setting to a single-layer pad", () => {
      updateDevice({ id: "pad-38", name: "Snare" });

      expect(chain2.set).toHaveBeenCalledWith("name", "Snare");
    });
  });

  // Path resolution stops at the first pad, so a nested rack's pad is only
  // findable by walking the live objects. Until it did, the pad spelling —
  // which is what read-device prints — was refused while the chain-index
  // spelling of the identical move went through.
  describe("within a nested Drum Rack", () => {
    let subChainD: RegisteredMockObject;

    beforeEach(() => {
      // Pad C1's first chain holds a Drum Rack of its own, with D1 and E1 pads.
      registerMockObject("chain-0", {
        path: livePath.track(0).device(0).chain(0),
        type: "DrumChain",
        properties: { in_note: 36, devices: children("nested-rack") },
      });
      registerMockObject("nested-rack", {
        path: livePath.track(0).device(0).chain(0).device(0),
        type: "RackDevice",
        properties: {
          can_have_drum_pads: 1,
          chains: children("sub-chain-d", "sub-chain-e"),
        },
      });
      subChainD = registerMockObject("sub-chain-d", {
        path: livePath.track(0).device(0).chain(0).device(0).chain(0),
        type: "DrumChain",
        properties: { in_note: 38 },
      });
      writesThroughSets(subChainD);
      registerMockObject("sub-chain-e", {
        path: livePath.track(0).device(0).chain(0).device(0).chain(1),
        type: "DrumChain",
        properties: { in_note: 40 },
      });
    });

    // The chain-index spelling reaches the whole pad. A nested rack's pads have
    // no id, so the path alone names the one its chains landed on. The pad
    // spelling reaches the pad's first chain, whose own path names the pad.
    it.each([
      [
        "pad",
        "t0/d0/pC1/c0/d0",
        { id: "sub-chain-d", path: "t0/d0/pC1/c0/d0/pE1/c0" },
      ],
      [
        "chain-index",
        "t0/d0/c0/d0",
        { path: "t0/d0/pC1/c0/d0/pE1", chainIds: ["sub-chain-d"] },
      ],
    ])("moves a nested pad named by the %s spelling", (_name, rack, entry) => {
      const result = updateDevice({
        path: `${rack}/pD1`,
        toPath: `${rack}/pE1`,
      });

      expect(subChainD.set).toHaveBeenCalledWith("in_note", 40);
      expect(result).toStrictEqual({
        ...entry,
        detail:
          "layered onto the pad, which now holds 2 layers: " +
          "t0/d0/pC1/c0/d0/pE1/c0 (this move), t0/d0/pC1/c0/d0/pE1/c1",
      });
      expect(capturedWarnings()).not.toContainEqual(
        expect.stringContaining("does not name a pad in this rack"),
      );
    });

    it("refuses a move out of the nested rack into the outer one", () => {
      expect(() =>
        updateDevice({ path: "t0/d0/pC1/c0/d0/pD1", toPath: "t0/d0/pE1" }),
      ).toThrow("does not name a pad in this rack");

      expect(subChainD.set).not.toHaveBeenCalledWith(
        "in_note",
        expect.anything(),
      );
    });

    it("refuses a move from the outer rack into the nested one", () => {
      expectPadMoveRefused("t0/d0/pC1/c0/d0/pE1");
    });
  });
});

// A toPath that parses but names no place a device can go skips only that
// move, so the rest of the batch still gets its other updates. One that doesn't
// parse was written wrong, and refuses the whole call.
describe("updateDevice - a toPath that does not resolve", () => {
  let first: RegisteredMockObject;
  let second: RegisteredMockObject;

  beforeEach(() => {
    mockNonExistentObjects();

    first = registerMockObject("123", { type: "PluginDevice" });
    second = registerMockObject("456", { type: "PluginDevice" });

    registerMockObject("live_set", { path: livePath.liveSet });
    registerMockObject("track-0", { path: livePath.track(0), type: "Track" });

    // t0/d0 is a Drum Rack (chains can't be auto-created in one) and t0/d1 is a
    // plain device (no chains at all).
    registerMockObject("drum-rack", {
      path: livePath.track(0).device(0),
      type: "RackDevice",
      properties: {
        can_have_chains: 1,
        can_have_drum_pads: 1,
        chains: children(),
      },
    });
    registerMockObject("plain-device", {
      path: livePath.track(0).device(1),
      type: "PluginDevice",
      properties: { can_have_chains: 0 },
    });
  });

  it.each([
    ["t99", 'not moved: nothing at toPath "t99"'],
    ["t99/d0", 'not moved: nothing at toPath "t99/d0"'],
    ["t99/d0/c0", 'not moved: Track in path "t99/d0/c0" does not exist'],
    ["t0/d5/c0", 'not moved: Device in path "t0/d5/c0" does not exist'],
    ["t0/d0/c0", "not moved: Auto-creating chains in Drum Racks"],
    [
      "t0/d1/c0",
      'not moved: Device at path "t0/d1/c0" does not support chains',
    ],
  ])("renames both devices and says why %s got no move", (toPath, reason) => {
    // One destination per device: a destination never covers both.
    const result = updateDevice({
      id: "123,456",
      toPath: `${toPath},${toPath}`,
      name: "X",
    });

    expect(first.set).toHaveBeenCalledWith("name", "X");
    expect(second.set).toHaveBeenCalledWith("name", "X");
    expect(result).toStrictEqual([
      { id: "123", detail: expect.stringContaining(reason) },
      { id: "456", detail: expect.stringContaining(reason) },
    ]);
    expect(capturedWarnings()).toStrictEqual([]);
  });

  it("refuses the call, renaming nothing, for a toPath that doesn't parse", () => {
    expect(() =>
      updateDevice({
        id: "123,456",
        toPath: "t0/d1/c0,garbage",
        name: "X",
      }),
    ).toThrow('invalid toPath "garbage"');
    expect(first.set).not.toHaveBeenCalled();
    expect(second.set).not.toHaveBeenCalled();
  });
});
