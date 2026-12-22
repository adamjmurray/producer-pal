// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic), Claude Code (Anthropic)
// SPDX-License-Identifier: MIT

import "#src/live-api-adapter/live-api-extensions.ts";

import { beforeEach, describe, expect, it, vi } from "vitest";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  type RegisteredMockObject,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  LIVE_API_DEVICE_TYPE_INSTRUMENT,
  LIVE_API_DEVICE_TYPE_MIDI_EFFECT,
} from "#src/tools/constants.ts";
import {
  type NestedParamTarget,
  isDrumPadSampleShortcut,
  resolveDrumChainSampleTarget,
  resolveNestedParamTarget,
  sayWhatWasLeft,
  splitForAdvice,
} from "../../nested-param-target.ts";
import { type ParamOutcome } from "../../param-reading.ts";
import {
  beginWarningCapture,
  capturedWarnings,
} from "#src/shared/max/v8-warning-capture.ts";

const RACK_PATH = "live_set tracks 0 devices 0";

/**
 * Register a Drum Rack with the given chain ids.
 * @param chainIds - Chain object ids to attach to the rack
 * @returns The rack mock
 */
function registerRack(chainIds: string[] = []): RegisteredMockObject {
  return registerMockObject("rack", {
    path: RACK_PATH,
    type: "RackDevice",
    properties: {
      can_have_drum_pads: 1,
      chains: chainIds.flatMap((id) => ["id", id]),
    },
  });
}

/**
 * Register a drum chain with an in_note and (optionally) devices + methods.
 * @param id - Chain object id
 * @param inNote - The chain's in_note (MIDI note of the pad it belongs to)
 * @param deviceIds - Device ids inside the chain
 * @param methods - Method overrides (e.g. insert_device)
 * @returns The chain mock
 */
function registerDrumChain(
  id: string,
  inNote: number,
  deviceIds: string[] = [],
  methods: Record<string, (...args: unknown[]) => unknown> = {},
): RegisteredMockObject {
  return registerMockObject(id, {
    type: "DrumChain",
    properties: {
      in_note: inNote,
      devices: deviceIds.flatMap((d) => ["id", d]),
    },
    methods,
  });
}

/**
 * Register an instrument with a class_display_name.
 * @param id - Device object id
 * @param className - class_display_name value
 * @param type - Live object type override
 * @returns The device mock
 */
function registerDevice(
  id: string,
  className: string,
  type = "Device",
): RegisteredMockObject {
  return registerMockObject(id, {
    type: type as RegisteredMockObject["type"],
    properties: {
      class_display_name: className,
      type: LIVE_API_DEVICE_TYPE_INSTRUMENT,
      multi_sample_mode: 0,
      parameters: children(),
    },
  });
}

/**
 * Register a MIDI effect, which Live sorts ahead of the instrument in a chain.
 * @param id - Device object id
 * @param className - class_display_name value
 * @returns The device mock
 */
function registerMidiEffect(
  id: string,
  className: string,
): RegisteredMockObject {
  return registerMockObject(id, {
    type: "Device",
    properties: {
      class_display_name: className,
      type: LIVE_API_DEVICE_TYPE_MIDI_EFFECT,
      parameters: children(),
    },
  });
}

/**
 * Register a Simpler in multi-sample mode, whose sample the Live API can't set.
 * @param id - Device object id
 * @returns The device mock
 */
function registerMultiSampleSimpler(id: string): RegisteredMockObject {
  return registerMockObject(id, {
    type: "SimplerDevice",
    properties: {
      class_display_name: "Simpler",
      type: LIVE_API_DEVICE_TYPE_INSTRUMENT,
      multi_sample_mode: 1,
      parameters: children(),
    },
  });
}

/**
 * Register a C1 pad holding two layers, each with its own Simpler.
 * @returns The first layer's chain mock
 */
function registerStackedPad(): RegisteredMockObject {
  registerRack(["chain-a", "chain-b"]);

  const first = registerDrumChain("chain-a", 36, ["simpler-a"]);

  registerDrumChain("chain-b", 36, ["simpler-b"]);
  registerDevice("simpler-a", "Simpler", "SimplerDevice");
  registerDevice("simpler-b", "Simpler", "SimplerDevice");

  return first;
}

/**
 * Register a single-layer C1 pad whose instrument sits at d1, behind a MIDI
 * effect — the layout that makes a written `d0` name the wrong device.
 * @returns The pad's chain mock
 */
function registerEffectThenSimpler(): RegisteredMockObject {
  registerRack(["chain-c1"]);

  const chain = registerDrumChain("chain-c1", 36, ["arp-1", "simpler-1"]);

  registerMidiEffect("arp-1", "Arpeggiator");
  registerDevice("simpler-1", "Simpler", "SimplerDevice");

  return chain;
}

/**
 * A rack with one C1 pad chain whose device slot auto-creates a Simpler.
 * @param deviceIds - What the chain already holds
 * @returns The chain mock
 */
function registerInsertablePadChain(
  deviceIds: string[] = [],
): RegisteredMockObject {
  registerRack(["chain-c1"]);

  return registerDrumChain("chain-c1", 36, deviceIds, {
    insert_device: () => ["id", "new-simpler"],
  });
}

/** The Simpler an insert on that chain hands back. */
function registerCreatedSimpler(): void {
  registerDevice("new-simpler", "Simpler", "SimplerDevice");
}

/** The nested pad the writes below address: D1 on the rack in the C1 pad. */
const NESTED_PAD = "pC1/c0/d0/pD1";
const D1 = 38;

interface NestedRacks {
  inner: RegisteredMockObject;
  outer: RegisteredMockObject;
}

/**
 * Register a Drum Rack whose C1 pad holds a nested Drum Rack. The nested rack
 * starts with `innerChainIds`; its insert_chain adds "inner-chain", the D1
 * layer a write has to create.
 * @param innerChainIds - Chains the nested rack already holds
 * @param canHaveDrumPads - 0 makes the nested device a plain rack instead
 * @returns The nested rack and the rack holding it
 */
function registerNestedRacks(
  innerChainIds: string[] = [],
  canHaveDrumPads = 1,
): NestedRacks {
  const chains = children(...innerChainIds);
  const outer = registerMockObject("outer-rack", {
    path: RACK_PATH,
    type: "RackDevice",
    properties: { can_have_drum_pads: 1, chains: children("outer-chain") },
  });

  registerMockObject("outer-chain", {
    path: `${RACK_PATH} chains 0`,
    type: "DrumChain",
    properties: { in_note: 36, devices: children("inner-rack") },
  });

  const inner = registerMockObject("inner-rack", {
    path: `${RACK_PATH} chains 0 devices 0`,
    type: "RackDevice",
    properties: {
      can_have_drum_pads: canHaveDrumPads,
      can_have_chains: 1,
      chains,
    },
    methods: {
      insert_chain: () => {
        chains.push("id", "inner-chain");

        return ["id", "inner-chain"];
      },
    },
  });

  return { inner, outer };
}

/**
 * Register a nested rack whose D1 pad has no chain, plus the chain and Simpler
 * a sample write has to make there.
 * @returns The nested rack and the rack holding it
 */
function registerEmptyNestedPad(): NestedRacks {
  const racks = registerNestedRacks();

  registerDrumChain("inner-chain", D1, [], {
    insert_device: () => ["id", "new-simpler"],
  });
  registerCreatedSimpler();

  return racks;
}

/**
 * Register a nested rack whose D1 pad holds two layers, each with a Simpler.
 * @returns The nested rack and the rack holding it
 */
function registerStackedNestedPad(): NestedRacks {
  const racks = registerNestedRacks(["layer-a", "layer-b"]);

  registerDrumChain("layer-a", D1, ["simpler-a"]);
  registerDrumChain("layer-b", D1, ["simpler-b"]);
  registerDevice("simpler-a", "Simpler", "SimplerDevice");
  registerDevice("simpler-b", "Simpler", "SimplerDevice");

  return racks;
}

/** @returns A LiveAPI handle to the registered rack */
function rack(): LiveAPI {
  return LiveAPI.from(RACK_PATH);
}

/**
 * Resolve a nested param target for a `sample` write, which takes the
 * device-creating path.
 * @param prefix - The path prefix addressing a slot under the rack
 * @param force - Allow the instrument-to-Simpler swap. A forced call is a new
 *   request, since a warning can't unlock force in its own request.
 * @returns The resolved target, or null when resolution warn-skips
 */
function resolveSampleTarget(prefix: string, force = false): NestedParamTarget {
  if (force) {
    beginWarningCapture();
  }

  return resolveNestedParamTarget(rack(), prefix, "sample", force);
}

/**
 * The device resolution landed on.
 * @param target - The value returned by resolveNestedParamTarget
 * @returns The device, or null when resolution skipped
 */
function deviceOf(target: NestedParamTarget): LiveAPI | null {
  return "device" in target ? target.device : null;
}

/**
 * Assert resolution skipped: it came back with a reason, and warned nothing —
 * the param's own result entry is where the reason is read.
 * @param target - The value returned by resolveNestedParamTarget
 * @param message - Substring the reason must contain
 */
function expectSkipped(target: NestedParamTarget, message: string): void {
  expect(target).toStrictEqual({
    reason: expect.stringContaining(message) as unknown as string,
  });
  expect(capturedWarnings()).toHaveLength(0);
}

/**
 * The reason resolution skipped, for a test asserting more than one thing about it.
 * @param target - The value returned by resolveNestedParamTarget
 * @returns The reason, or "" when resolution did not skip
 */
function reasonOf(target: NestedParamTarget): string {
  return "reason" in target ? target.reason : "";
}

/**
 * Assert no device was inserted into the chain.
 * @param chain - The chain mock to inspect
 */
function expectNoDeviceInserted(chain: RegisteredMockObject): void {
  expect(chain.call).not.toHaveBeenCalledWith(
    "insert_device",
    expect.anything(),
  );
}

describe("isDrumPadSampleShortcut", () => {
  it("is true for a sample write on a pad, with or without chain/device segments", () => {
    expect(isDrumPadSampleShortcut("pC1", "sample")).toBe(true);
    expect(isDrumPadSampleShortcut("pC1/c1", "sample")).toBe(true);
    expect(isDrumPadSampleShortcut("pC1/c1/d0", "sample")).toBe(true);
    expect(isDrumPadSampleShortcut("pC1", "Sample")).toBe(true);
  });

  it("is false for a param name other than sample", () => {
    expect(isDrumPadSampleShortcut("pC1", "gainDb")).toBe(false);
  });

  it("is false for a prefix that isn't a drum pad", () => {
    expect(isDrumPadSampleShortcut("c0/d0", "sample")).toBe(false);
  });

  it("is false for an empty prefix", () => {
    expect(isDrumPadSampleShortcut("", "sample")).toBe(false);
  });

  it("is false for nesting past the pad shortcut's own grammar", () => {
    expect(isDrumPadSampleShortcut("pC1/d0/c0", "sample")).toBe(false);
  });
});

describe("splitForAdvice", () => {
  it("matches the resolution split when the param name has no '/'", () => {
    expect(splitForAdvice("c0/d0/Volume")).toStrictEqual({
      path: "c0/d0",
      name: "Volume",
    });
    expect(splitForAdvice("pC1/d0/gainDb")).toStrictEqual({
      path: "pC1/d0",
      name: "gainDb",
    });
  });

  it("keeps a slash-named param whole instead of splitting off its last word", () => {
    expect(splitForAdvice("c0/d0/Dry/Wet")).toStrictEqual({
      path: "c0/d0",
      name: "Dry/Wet",
    });
  });

  it("never consumes the last segment as path, even if it looks like one", () => {
    // "d0" matches the path-segment shape, but it's the whole remainder after
    // "c0" — nothing is left to be a name if it's also consumed as path.
    expect(splitForAdvice("c0/d0")).toStrictEqual({ path: "c0", name: "d0" });
  });
});

// The pad is the address for its own sample, so a `sample` write aimed at the
// pad (or one of its layers) gets the same policy as the rack's "pC1/sample"
// shortcut — the pad path is what read-device prints, and a model uses it.
describe("resolveDrumChainSampleTarget", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates a Simpler on an empty chain", () => {
    const chain = registerInsertablePadChain();

    registerCreatedSimpler();

    const target = resolveDrumChainSampleTarget(
      LiveAPI.from("id chain-c1"),
      false,
    );

    expect(chain.call).toHaveBeenCalledWith("insert_device", "Simpler");
    expect(deviceOf(target)?.id).toBe("new-simpler");
  });

  it("reuses the Simpler the chain already holds", () => {
    registerRack(["chain-c1"]);
    const chain = registerDrumChain("chain-c1", 36, ["existing-simpler"]);

    registerDevice("existing-simpler", "Simpler", "SimplerDevice");

    const target = resolveDrumChainSampleTarget(
      LiveAPI.from("id chain-c1"),
      false,
    );

    expectNoDeviceInserted(chain);
    expect(deviceOf(target)?.id).toBe("existing-simpler");
  });

  it("skips another instrument with the same reason the rack shortcut gives", () => {
    const chain = registerInsertablePadChain(["ds-1"]);

    registerDevice("ds-1", "DrumSampler");

    expectSkipped(
      resolveDrumChainSampleTarget(LiveAPI.from("id chain-c1"), false),
      "it holds a DrumSampler, whose sample the Live API can't set",
    );
    expect(chain.call).not.toHaveBeenCalledWith("delete_device", 0);
    expectNoDeviceInserted(chain);
  });

  it("swaps that instrument for a Simpler under force", () => {
    const chain = registerInsertablePadChain(["ds-1"]);

    registerDevice("ds-1", "DrumSampler");
    registerCreatedSimpler();
    resolveDrumChainSampleTarget(LiveAPI.from("id chain-c1"), false);
    beginWarningCapture();

    const target = resolveDrumChainSampleTarget(
      LiveAPI.from("id chain-c1"),
      true,
    );

    expect(chain.call).toHaveBeenCalledWith("delete_device", 0);
    expect(deviceOf(target)?.id).toBe("new-simpler");
  });
});

describe("resolveNestedParamTarget", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("sample write to a drum-pad slot", () => {
    it("creates a Simpler on an empty pad", () => {
      const chain = registerInsertablePadChain();

      registerCreatedSimpler();

      const target = resolveSampleTarget("pC1/d0");

      expect(chain.call).toHaveBeenCalledWith("insert_device", "Simpler");
      expect(deviceOf(target)?.id).toBe("new-simpler");
    });

    it("reuses an existing Simpler without inserting a new one", () => {
      registerRack(["chain-c1"]);
      const chain = registerDrumChain("chain-c1", 36, ["existing-simpler"]);

      registerDevice("existing-simpler", "Simpler", "SimplerDevice");

      const target = resolveSampleTarget("pC1/d0");

      expectNoDeviceInserted(chain);
      expect(deviceOf(target)?.id).toBe("existing-simpler");
    });

    it("skips a non-Simpler instrument without force, leaving it intact", () => {
      const chain = registerInsertablePadChain(["ds-1"]);

      registerDevice("ds-1", "DrumSampler");

      const target = resolveSampleTarget("pC1/d0");

      expectSkipped(target, "sample write SKIPPED on pad t0/d0/pC1");
      expect(chain.call).not.toHaveBeenCalledWith("delete_device", 0);
      expectNoDeviceInserted(chain);
    });

    it("names force:true and the non-destructive alternatives in the skip reason", () => {
      registerRack(["chain-c1"]);
      registerDrumChain("chain-c1", 36, ["ds-1"]);
      registerDevice("ds-1", "DrumSampler");

      const reason = reasonOf(resolveSampleTarget("pC1/d0"));

      expect(reason).toContain("force:true");
      expect(reason).toContain("another pad");
      expect(reason).toContain('ppal-duplicate type:"device"');
    });

    it("replaces a non-Simpler instrument with a Simpler under force, and says so", () => {
      const chain = registerInsertablePadChain(["ds-1"]);

      registerDevice("ds-1", "DrumSampler");
      registerCreatedSimpler();
      resolveSampleTarget("pC1/d0");

      const target = resolveSampleTarget("pC1/d0", true);

      expect(chain.call).toHaveBeenCalledWith("delete_device", 0);
      expect(chain.call).toHaveBeenCalledWith("insert_device", "Simpler");
      expect(deviceOf(target)?.id).toBe("new-simpler");
      expect(capturedWarnings()).toContainEqual(
        expect.stringContaining("replaced a DrumSampler"),
      );
    });

    // force is not device-specific: any instrument whose sample the Live API
    // can't set is swappable, not just the DrumSampler that motivated the guard.
    it("skips any other instrument without force, and swaps it under force", () => {
      const chain = registerInsertablePadChain(["op-1"]);

      registerDevice("op-1", "Operator");
      registerCreatedSimpler();

      expectSkipped(resolveSampleTarget("pC1/d0"), "it holds an Operator");
      expectNoDeviceInserted(chain);

      expect(deviceOf(resolveSampleTarget("pC1/d0", true))?.id).toBe(
        "new-simpler",
      );
      expect(chain.call).toHaveBeenCalledWith("delete_device", 0);
    });

    it("skips a multi-sample Simpler without force, and swaps it under force", () => {
      const chain = registerInsertablePadChain(["ms-1"]);

      registerMultiSampleSimpler("ms-1");
      registerCreatedSimpler();

      expectSkipped(
        resolveSampleTarget("pC1/d0"),
        "it holds a Simpler in multi-sample mode",
      );
      expectNoDeviceInserted(chain);

      expect(deviceOf(resolveSampleTarget("pC1/d0", true))?.id).toBe(
        "new-simpler",
      );
      expect(chain.call).toHaveBeenCalledWith("delete_device", 0);
    });

    // Live sorts MIDI effects ahead of the instrument, so d0 is not the
    // instrument on any pad holding one. Resolving by index would target — and
    // under force delete — the wrong device.
    it("finds the instrument behind a MIDI effect rather than device 0", () => {
      const chain = registerEffectThenSimpler();
      const target = resolveSampleTarget("pC1");

      expectNoDeviceInserted(chain);
      expect(deviceOf(target)?.id).toBe("simpler-1");
    });

    it("deletes the instrument's own index under force, not device 0", () => {
      const chain = registerInsertablePadChain(["arp-1", "op-1"]);

      registerMidiEffect("arp-1", "Arpeggiator");
      registerDevice("op-1", "Operator");
      registerCreatedSimpler();
      resolveSampleTarget("pC1");

      expect(deviceOf(resolveSampleTarget("pC1", true))?.id).toBe(
        "new-simpler",
      );
      expect(chain.call).toHaveBeenCalledWith("delete_device", 1);
      expect(chain.call).not.toHaveBeenCalledWith("delete_device", 0);
    });

    // A sample belongs to one layer. Naming a stacked pad without saying which
    // used to load the first one silently, and under force replace an
    // instrument nobody named.
    it("skips a stacked pad when no layer is named", () => {
      const first = registerStackedPad();
      const target = resolveSampleTarget("pC1");

      expectSkipped(target, "it has 2 layers");
      expectNoDeviceInserted(first);
      // The retries are param names relative to the rack, not pad paths.
      expect(reasonOf(target)).toContain('"pC1/c0/sample", "pC1/c1/sample"');
    });

    // A device index names no layer, so it settles nothing on a stacked pad.
    it("skips a stacked pad addressed by device index alone", () => {
      registerStackedPad();

      expectSkipped(resolveSampleTarget("pC1/d0"), "it has 2 layers");
    });

    it("writes the named layer of a stacked pad", () => {
      registerStackedPad();

      expect(deviceOf(resolveSampleTarget("pC1/c1"))?.id).toBe("simpler-b");
    });

    // Live sorts MIDI effects ahead of the instrument, so a `d0` written out of
    // habit names the effect. Writing anyway would make the index look honored.
    it("skips when the device index is not the pad's instrument", () => {
      const chain = registerEffectThenSimpler();
      const target = resolveSampleTarget("pC1/d0");

      expectSkipped(target, "d0 is not its instrument, which is at d1");
      expectNoDeviceInserted(chain);
      expect(reasonOf(target)).toContain('"pC1/sample"');
    });

    it("keeps the named layer in the retry it suggests", () => {
      registerEffectThenSimpler();

      expectSkipped(resolveSampleTarget("pC1/c0/d0"), '"pC1/c0/sample"');
    });

    // Nothing is there to contradict the index, and refusing would break the
    // build flow that loads a whole rack in one call.
    it("creates a Simpler on an empty pad whatever device index is written", () => {
      const chain = registerInsertablePadChain();

      registerCreatedSimpler();

      expect(deviceOf(resolveSampleTarget("pC1/d9"))?.id).toBe("new-simpler");
      expect(chain.call).toHaveBeenCalledWith("insert_device", "Simpler");
    });

    it("creates a Simpler on a pad holding only MIDI effects", () => {
      const chain = registerInsertablePadChain(["arp-1"]);

      registerMidiEffect("arp-1", "Arpeggiator");
      registerCreatedSimpler();

      const target = resolveSampleTarget("pC1/d0");

      expect(chain.call).not.toHaveBeenCalledWith("delete_device", 0);
      expect(deviceOf(target)?.id).toBe("new-simpler");
    });

    it("says so when the pad chain can't be resolved or created", () => {
      registerRack([]);

      const target = resolveSampleTarget("pZ9/d0");

      expectSkipped(target, "could not resolve or create drum pad");
    });

    it("refuses to auto-create a pad chain on a non-drum rack (leaves no stray chain)", () => {
      // A plain chain-capable Rack (not a Drum Rack) addressed with a pad path:
      // the guard must warn-skip before insert_chain, or it would strand an
      // empty chain in the wrong rack.
      const rackMock = registerMockObject("rack", {
        path: RACK_PATH,
        type: "RackDevice",
        properties: {
          can_have_drum_pads: 0,
          can_have_chains: 1,
          chains: [],
        },
      });

      const target = resolveSampleTarget("pC1/d0");

      expectSkipped(target, "could not resolve or create drum pad");
      expect(rackMock.call).not.toHaveBeenCalledWith("insert_chain");
    });

    it("says so when Simpler creation returns no id", () => {
      registerRack(["chain-c1"]);
      registerDrumChain("chain-c1", 36, [], {
        insert_device: () => ["id", undefined],
      });

      const target = resolveSampleTarget("pC1/d0");

      expectSkipped(target, "failed to create a Simpler");
    });

    it("says so when the created Simpler does not read back", () => {
      registerRack(["chain-c1"]);
      registerDrumChain("chain-c1", 36, [], {
        insert_device: () => ["id", "0"],
      });

      const target = resolveSampleTarget("pC1/d0");

      expectSkipped(target, "could not be read back");
    });

    it("accepts an explicit chain 0 in the prefix", () => {
      // "c0" is a valid chain index (the boundary is `< 0`, not `<= 0`): the
      // prefix must still parse as a pad slot rather than falling through to
      // general resolution.
      registerRack(["chain-c1"]);
      registerDrumChain("chain-c1", 36, ["existing-simpler"]);
      registerDevice("existing-simpler", "Simpler", "SimplerDevice");

      const target = resolveSampleTarget("pC1/c0");

      expect(deviceOf(target)?.id).toBe("existing-simpler");
    });

    it("says so when Simpler creation returns nothing at all", () => {
      // insert_device returning undefined (not a tuple) must warn-skip, not
      // throw while indexing the missing result.
      registerRack(["chain-c1"]);
      registerDrumChain("chain-c1", 36, [], {
        insert_device: () => null,
      });

      const target = resolveSampleTarget("pC1/d0");

      expectSkipped(target, "failed to create a Simpler");
    });

    it("defaults the device slot to 0 when only the pad is given", () => {
      registerRack(["chain-c1"]);
      registerDrumChain("chain-c1", 36, ["existing-simpler"]);
      registerDevice("existing-simpler", "Simpler", "SimplerDevice");

      const target = resolveSampleTarget("pC1");

      expect(deviceOf(target)?.id).toBe("existing-simpler");
    });
  });

  describe("general (non-sample) resolution", () => {
    it("resolves an existing pad device for a non-sample param", () => {
      registerRack(["chain-c1"]);
      registerDrumChain("chain-c1", 36, ["existing-simpler"]);
      registerDevice("existing-simpler", "Simpler", "SimplerDevice");

      const target = resolveNestedParamTarget(rack(), "pC1/d0", "gainDb");

      expect(deviceOf(target)?.id).toBe("existing-simpler");
    });

    it("says so when the prefix resolves to a chain, not a device", () => {
      registerRack(["chain-c1"]);
      registerDrumChain("chain-c1", 36, []);

      const target = resolveNestedParamTarget(rack(), "pC1", "gainDb");

      expectSkipped(target, "resolves to a chain");
    });

    it("says so when no device is found at the prefix", () => {
      registerRack(["chain-c1"]);
      registerDrumChain("chain-c1", 36, []);

      const target = resolveNestedParamTarget(rack(), "pC1/d0", "gainDb");

      expectSkipped(target, "no device at");
    });

    it("treats a non-pad prefix as a general device path", () => {
      registerMockObject("rack", {
        path: RACK_PATH,
        type: "RackDevice",
        properties: { chains: ["id", "reg-chain"] },
      });
      registerMockObject("reg-chain", {
        type: "Chain",
        properties: { devices: ["id", "reg-dev"] },
      });
      registerDevice("reg-dev", "Operator");

      const target = resolveNestedParamTarget(rack(), "c0/d0", "sample");

      expect(deviceOf(target)?.id).toBe("reg-dev");
    });
  });

  describe("malformed prefixes fall through to general resolution", () => {
    let chain: RegisteredMockObject;

    beforeEach(() => {
      registerRack(["chain-c1"]);
      chain = registerDrumChain("chain-c1", 36, [], {
        insert_device: () => ["id", "should-not-create"],
      });
    });

    it.each([
      ["", "no path before the param name"],
      ["p", "no device at"],
      ["pC1/cX", "no device at"],
      ["pC1/c-1", "no device at"],
      ["pC1/dX", "no device at"],
      ["pC1/d-1", "no device at"],
      ["pC1/d0/x", "no device at"],
    ])("does not pad-create for prefix '%s'", (prefix, message) => {
      const target = resolveSampleTarget(prefix);

      expectSkipped(target, message);
      expectNoDeviceInserted(chain);
    });
  });
});
// A `sample` write can address a pad on a Drum Rack nested in another rack's
// pad. That pad behaves like one on the addressed rack: its chain and the
// Simpler to hold the sample are made when they're missing.
describe("sample write below a nested drum rack", () => {
  it("creates the nested pad's chain and a Simpler to hold the sample", () => {
    const { inner, outer } = registerEmptyNestedPad();

    expect(deviceOf(resolveSampleTarget(NESTED_PAD))?.id).toBe("new-simpler");
    // The chain lands on the rack that holds the pad, not on the outer one,
    // whose own C1 chain is already there.
    expect(inner.call).toHaveBeenCalledWith("insert_chain");
    expect(outer.call).not.toHaveBeenCalledWith("insert_chain");
  });

  // The outer pad's chain 0 is implied, exactly as it is at the top level.
  it("creates it with the outer chain segment left out", () => {
    const { inner } = registerEmptyNestedPad();

    expect(deviceOf(resolveSampleTarget("pC1/d0/pD1"))?.id).toBe("new-simpler");
    expect(inner.call).toHaveBeenCalledWith("insert_chain");
  });

  it("reuses the Simpler the nested pad already holds", () => {
    const { inner } = registerNestedRacks(["held-chain"]);

    registerDrumChain("held-chain", D1, ["held-simpler"]);
    registerDevice("held-simpler", "Simpler", "SimplerDevice");

    expect(deviceOf(resolveSampleTarget(`${NESTED_PAD}/d0`))?.id).toBe(
      "held-simpler",
    );
    expect(inner.call).not.toHaveBeenCalledWith("insert_chain");
  });

  it("lists the nested pad's own layers when it is stacked", () => {
    registerStackedNestedPad();

    // The retries are param names the caller resends as-is, so they carry the
    // whole prefix down to the nested pad.
    expectSkipped(
      resolveSampleTarget(NESTED_PAD),
      `"${NESTED_PAD}/c0/sample", "${NESTED_PAD}/c1/sample"`,
    );
  });

  it("writes the named layer of a stacked nested pad", () => {
    registerStackedNestedPad();

    expect(deviceOf(resolveSampleTarget(`${NESTED_PAD}/c1`))?.id).toBe(
      "simpler-b",
    );
  });

  // A rack inside a pad is only reachable through a chain that already holds
  // it, so a walk that finds no device has nothing the write could create.
  it("skips when the walk to the nested rack finds no device", () => {
    const { inner } = registerEmptyNestedPad();

    expectSkipped(
      resolveSampleTarget("pC1/c0/d9/pD1"),
      'no device at "t0/d0/pC1/c0/d9"',
    );
    expect(inner.call).not.toHaveBeenCalledWith("insert_chain");
  });

  it("skips a nested device that is not a Drum Rack, stranding no chain", () => {
    const { inner } = registerNestedRacks([], 0);

    expectSkipped(
      resolveSampleTarget(NESTED_PAD),
      `could not resolve or create drum pad "t0/d0/${NESTED_PAD}"`,
    );
    expect(inner.call).not.toHaveBeenCalledWith("insert_chain");
  });

  // The cap on auto-created chains is the rack's, wherever the rack sits.
  it("stops at the auto-create cap one level down too", () => {
    const { inner } = registerEmptyNestedPad();

    expect(() => resolveSampleTarget(`${NESTED_PAD}/c20`)).toThrow(
      "Cannot auto-create 21 drum pad chains (max: 16)",
    );
    expect(inner.call).not.toHaveBeenCalledWith("insert_chain");
  });

  it("is the sample shortcut, so it is never reported as deprecated", () => {
    expect(isDrumPadSampleShortcut(NESTED_PAD, "sample")).toBe(true);
    expect(isDrumPadSampleShortcut(`${NESTED_PAD}/c1/d0`, "sample")).toBe(true);
  });

  it("leaves a non-sample param on read-only navigation", () => {
    const { inner } = registerNestedRacks(["held-chain"]);

    registerDrumChain("held-chain", D1, ["held-simpler"]);
    registerDevice("held-simpler", "Simpler", "SimplerDevice");

    const target = resolveNestedParamTarget(
      rack(),
      `${NESTED_PAD}/d0`,
      "gainDb",
    );

    expect(deviceOf(target)?.id).toBe("held-simpler");
    expect(inner.call).not.toHaveBeenCalledWith("insert_chain");
  });
});

describe("sayWhatWasLeft", () => {
  const device = {} as unknown as LiveAPI;
  const read = (): unknown => "kick.wav";

  it("returns the entries as they are when the call made nothing", () => {
    const outcomes: ParamOutcome[] = [{ name: "x", ok: false, detail: "no" }];

    expect(sayWhatWasLeft({ device }, outcomes)).toBe(outcomes);
  });

  it("notes what was made on failed and pseudo-param entries only", () => {
    const made = "made an empty Simpler on C1";
    const outcomes: ParamOutcome[] = [
      { name: "gain", ok: false, detail: "no such param" },
      { name: "sample", read },
      { id: "5", name: "Volume", requested: 0.5 },
      { name: "pan", detail: "set again later in this call" },
    ];

    expect(sayWhatWasLeft({ device, made }, outcomes)).toStrictEqual([
      { name: "gain", ok: false, detail: `no such param; ${made}` },
      { name: "sample", read, made },
      { id: "5", name: "Volume", requested: 0.5 },
      { name: "pan", detail: "set again later in this call" },
    ]);
  });
});
