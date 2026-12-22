// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// What a pad sample write says it made and left behind, and the spellings the
// pad shortcut and its advice split accept.

import "#src/live-api-adapter/live-api-extensions.ts";

import { beforeEach, describe, expect, it, vi } from "vitest";
import { beginWarningCapture } from "#src/shared/max/v8-warning-capture.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  clearMockRegistry,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { LIVE_API_DEVICE_TYPE_INSTRUMENT } from "#src/tools/constants.ts";
import { newTargetNotes } from "#src/tools/shared/helpers/target-notes.ts";
import {
  liveApiAtDevicePath,
  withDevicePathCache,
} from "../../path/with-device-path-cache.ts";
import {
  isDrumPadSampleShortcut,
  resolveDrumChainSampleTarget,
  resolveNestedParamTarget,
  splitForAdvice,
} from "../../nested-param-target.ts";

const RACK_PATH = "live_set tracks 0 devices 0";
const CHAIN_0 = `${RACK_PATH} chains 0`;
const MADE_ON_PAD_C1 = "left an empty Simpler on pad t0/d0/pC1";

type Methods = Record<string, (...args: unknown[]) => unknown>;

/**
 * Register a Drum Rack.
 * @param chains - The rack's chain list
 * @param methods - What the rack answers to calls
 */
function registerDrumRack(chains: string[], methods: Methods = {}): void {
  registerMockObject("rack", {
    path: RACK_PATH,
    type: "RackDevice",
    properties: {
      can_have_drum_pads: 1,
      chains,
    },
    methods,
  });
}

/**
 * Register a drum chain on a pad.
 * @param id - Its mock id
 * @param path - Its Live path
 * @param inNote - The note of its pad
 * @param devices - Mock ids of its devices
 * @param methods - What it answers to calls
 */
function registerPadChain(
  id: string,
  path: string,
  inNote: number,
  devices: string[] = [],
  methods: Methods = {},
): void {
  registerMockObject(id, {
    path,
    type: "DrumChain",
    properties: { in_note: inNote, devices: children(...devices) },
    methods,
  });
}

/** Register the Simpler that an insert on a pad's chain hands back. */
function registerNewSimpler(): void {
  registerMockObject("new-simpler", {
    type: "SimplerDevice",
    properties: {
      class_display_name: "Simpler",
      type: LIVE_API_DEVICE_TYPE_INSTRUMENT,
      multi_sample_mode: 0,
      parameters: children(),
    },
  });
}

const INSERTS_SIMPLER = { insert_device: () => ["id", "new-simpler"] };

/** @returns The rack at the path every test here uses */
function rack(): LiveAPI {
  return LiveAPI.from(RACK_PATH);
}

/**
 * Register a Drum Rack whose insert_chain adds a chain on C1, and the Simpler a
 * write to that chain makes.
 */
function registerRackThatGrows(): void {
  const chains = children();
  let made = 0;

  registerDrumRack(chains, {
    insert_chain: () => {
      const id = `made-${String(made++)}`;

      chains.push("id", id);

      return ["id", id];
    },
  });

  for (let i = 0; i < 3; i++) {
    registerPadChain(
      `made-${String(i)}`,
      `${RACK_PATH} chains ${String(i)}`,
      36,
      [],
      INSERTS_SIMPLER,
    );
  }

  registerNewSimpler();
}

describe("a sample write to a pad with no chain yet", () => {
  beforeEach(() => {
    clearMockRegistry();
  });

  it("says each thing it made as it lands, and what is left", () => {
    registerRackThatGrows();

    const landed = vi.fn();
    const target = resolveNestedParamTarget(
      rack(),
      "pC1",
      "sample",
      false,
      newTargetNotes(landed),
    );

    expect(landed.mock.calls).toStrictEqual([
      ["pad chain made"],
      ["Simpler made"],
    ]);
    expect(target).toStrictEqual(
      expect.objectContaining({ made: MADE_ON_PAD_C1 }),
    );
  });

  it.each([
    ["pC1/c1", "left an empty Simpler and an empty chain on pad t0/d0/pC1"],
    ["pC1/c2", "left an empty Simpler and 2 empty chains on pad t0/d0/pC1"],
  ])(
    "counts the chains it made below the layer that holds the Simpler: %s",
    (prefix, made) => {
      registerRackThatGrows();

      expect(resolveNestedParamTarget(rack(), prefix, "sample")).toStrictEqual(
        expect.objectContaining({ made }),
      );
    },
  );

  it("names the chain it left when the Simpler could not be made", () => {
    registerRackThatGrows();
    registerPadChain("made-0", CHAIN_0, 36, [], { insert_device: () => null });

    expect(resolveNestedParamTarget(rack(), "pC1", "sample")).toStrictEqual({
      reason:
        "failed to create a Simpler on the drum pad; left an empty chain on pad t0/d0/pC1",
    });
  });
});

describe("a sample write to a pad whose chain was already there", () => {
  beforeEach(() => {
    clearMockRegistry();
  });

  it("says only that the Simpler failed when it made nothing else", () => {
    registerDrumRack(children("chain"));
    registerPadChain("chain", CHAIN_0, 36, [], { insert_device: () => null });

    expect(resolveNestedParamTarget(rack(), "pC1", "sample")).toStrictEqual({
      reason: "failed to create a Simpler on the drum pad",
    });
  });

  /**
   * A C1 chain holding a Drum Sampler, on a rack that takes a new Simpler.
   * @param insertDevice - What the chain answers to insert_device
   */
  function registerSamplerPad(insertDevice: () => unknown): void {
    registerDrumRack(children("chain"));
    registerPadChain("chain", CHAIN_0, 36, ["sampler"], {
      insert_device: insertDevice,
      delete_device: () => null,
    });
    registerMockObject("sampler", {
      type: "Device",
      properties: {
        class_display_name: "DrumSampler",
        type: LIVE_API_DEVICE_TYPE_INSTRUMENT,
        parameters: children(),
      },
    });
    registerNewSimpler();
  }

  it("holds a swap back when force is left out, as often as it is asked", () => {
    registerSamplerPad(() => ["id", "new-simpler"]);

    for (let ask = 0; ask < 2; ask++) {
      beginWarningCapture();
      expect(resolveNestedParamTarget(rack(), "pC1", "sample")).toStrictEqual({
        reason: expect.stringContaining("SKIPPED"),
      });
    }
  });

  it("leaves nothing cached from before the instrument went or the Simpler came", () => {
    const seenDuringInsert: LiveAPI[] = [];

    registerSamplerPad(() => {
      seenDuringInsert.push(liveApiAtDevicePath(CHAIN_0));

      return ["id", "new-simpler"];
    });

    // A forced call is a new request, and only a skip's warning unlocks it.
    resolveNestedParamTarget(rack(), "pC1", "sample");
    beginWarningCapture();

    withDevicePathCache(() => {
      const before = liveApiAtDevicePath(CHAIN_0);

      resolveNestedParamTarget(rack(), "pC1", "sample", true);

      // The delete came before the insert: nothing from before it survives it.
      expect(seenDuringInsert[0]).not.toBe(before);
      // The insert came last: nothing from before it survives it either.
      expect(liveApiAtDevicePath(CHAIN_0)).not.toBe(seenDuringInsert[0]);
    });
  });

  it("says the instrument was removed and the Simpler made, when forced", () => {
    registerSamplerPad(() => ["id", "new-simpler"]);

    const landed = vi.fn();

    resolveNestedParamTarget(
      rack(),
      "pC1",
      "sample",
      false,
      newTargetNotes(landed),
    );
    landed.mockClear();

    // The skip above warned; a forced call is a new request, so it may swap.
    beginWarningCapture();

    const target = resolveNestedParamTarget(
      rack(),
      "pC1",
      "sample",
      true,
      newTargetNotes(landed),
    );

    expect(landed.mock.calls).toStrictEqual([
      ["instrument removed"],
      ["Simpler made"],
    ]);
    expect(target).toStrictEqual(
      expect.objectContaining({ made: MADE_ON_PAD_C1 }),
    );
  });
});

describe("resolveDrumChainSampleTarget - the pad a chain is on", () => {
  beforeEach(() => {
    clearMockRegistry();
  });

  it("names the pad of a chain whose layer index has two digits", () => {
    const ids = Array.from({ length: 11 }, (_, i) => `layer-${String(i)}`);

    registerDrumRack(children(...ids));

    for (const [i, id] of ids.entries()) {
      registerPadChain(
        id,
        `${RACK_PATH} chains ${String(i)}`,
        36,
        [],
        INSERTS_SIMPLER,
      );
    }

    registerNewSimpler();

    expect(
      resolveDrumChainSampleTarget(
        LiveAPI.from(`${RACK_PATH} chains 10`),
        false,
      ),
    ).toStrictEqual(expect.objectContaining({ made: MADE_ON_PAD_C1 }));
  });

  it("names the pad of a chain in a rack nested in a pad", () => {
    registerDrumRack(children("outer-chain"));
    registerPadChain("outer-chain", CHAIN_0, 36, ["inner"]);
    registerMockObject("inner", {
      path: `${CHAIN_0} devices 0`,
      type: "RackDevice",
      properties: { can_have_drum_pads: 1, chains: children("inner-chain") },
    });
    registerPadChain(
      "inner-chain",
      `${CHAIN_0} devices 0 chains 0`,
      38,
      [],
      INSERTS_SIMPLER,
    );
    registerNewSimpler();

    expect(
      resolveDrumChainSampleTarget(
        LiveAPI.from(`${CHAIN_0} devices 0 chains 0`),
        false,
      ),
    ).toStrictEqual(
      expect.objectContaining({
        made: "left an empty Simpler on pad t0/d0/pC1/c0/d0/pD1",
      }),
    );
  });
});

describe("a pad's prefix", () => {
  it.each(["pC1/", "/pC1", "pC1//"])(
    "is the sample shortcut with stray slashes: %s",
    (prefix) => {
      expect(isDrumPadSampleShortcut(prefix, "sample")).toBe(true);
    },
  );

  it("is not the shortcut when a segment after the pad is neither c nor d", () => {
    expect(isDrumPadSampleShortcut("pC1/x5", "sample")).toBe(false);
  });

  it.each([
    ["c10/Gain", { path: "c10", name: "Gain" }],
    ["d12/Gain", { path: "d12", name: "Gain" }],
    ["rc10/Gain", { path: "rc10", name: "Gain" }],
    ["c0x/Gain", { path: "", name: "c0x/Gain" }],
    ["xc0/Gain", { path: "", name: "xc0/Gain" }],
    ["rcx/Gain", { path: "", name: "rcx/Gain" }],
    ["d0x/Gain", { path: "", name: "d0x/Gain" }],
  ])(
    "splits %s for advice by the segments that look like path",
    (key, split) => {
      expect(splitForAdvice(key)).toStrictEqual(split);
    },
  );
});

describe("a sample write through a prefix that ends in a chain", () => {
  beforeEach(() => {
    clearMockRegistry();
  });

  it("finds no rack there, since the walk lands on a chain", () => {
    registerDrumRack(children("chain"));
    registerPadChain("chain", CHAIN_0, 36);

    expect(
      resolveNestedParamTarget(rack(), "pC1/c0/pD1", "sample"),
    ).toStrictEqual({ reason: 'no device at "t0/d0/pC1/c0"' });
  });
});
