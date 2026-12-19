// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// The edges of drum-pad navigation: indexes that name nothing, notes at the end
// of the range, and the texts a model reads.

import "#src/live-api-adapter/live-api-extensions.ts";

import { beforeEach, describe, expect, it } from "vitest";
import { capturedWarnings } from "#src/shared/max/v8-warning-capture.ts";
import {
  clearMockRegistry,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  drumChainSegmentNamer,
  drumPadPath,
  navigateRemainingSegments,
  nestedDrumRackHint,
  resolveDrumPadFromPath,
  warnRackRelativeDrumChainSpelling,
} from "../device-drumpad-navigation.ts";

const RACK_PATH = "live_set tracks 0 devices 0";

/**
 * A rack with one chain, one return chain and one device.
 * @returns The rack
 */
function registerPlainRack(): LiveAPI {
  registerMockObject("rack", {
    path: RACK_PATH,
    type: "RackDevice",
    properties: {
      chains: ["id", "chain0"],
      return_chains: ["id", "rchain0"],
      devices: ["id", "dev0"],
    },
  });
  registerMockObject("chain0", { type: "Chain" });
  registerMockObject("rchain0", { type: "Chain" });
  registerMockObject("dev0", { type: "Device" });

  return LiveAPI.from(RACK_PATH);
}

/**
 * Register a drum rack whose chains answer to the given notes, in order.
 * @param inNotes - Each chain's in_note
 */
function registerKit(...inNotes: number[]): void {
  const ids = inNotes.map((_, index) => `chain-${String(index)}`);

  registerMockObject("rack", {
    path: RACK_PATH,
    type: "RackDevice",
    properties: {
      can_have_drum_pads: 1,
      chains: ids.flatMap((id) => ["id", id]),
    },
  });

  for (const [index, id] of ids.entries()) {
    registerMockObject(id, {
      path: `${RACK_PATH} chains ${String(index)}`,
      type: "DrumChain",
      properties: { in_note: inNotes[index] },
    });
  }
}

describe("navigateRemainingSegments - an index that names nothing", () => {
  beforeEach(() => {
    clearMockRegistry();
  });

  it.each([
    ["a negative device", "d-1", "device"],
    ["a device that is not a number", "dx", "device"],
    ["a negative chain", "c-1", "chain"],
    ["a chain that is not a number", "cx", "chain"],
    ["a negative return chain", "rc-1", "chain"],
  ])("stops at %s", (_, segment, targetType) => {
    const rack = registerPlainRack();

    expect(navigateRemainingSegments(rack, [segment])).toStrictEqual({
      target: null,
      targetType,
    });
  });

  it("still takes the first index of each kind", () => {
    const rack = registerPlainRack();

    expect(navigateRemainingSegments(rack, ["d0"]).target?.id).toBe("dev0");
    expect(navigateRemainingSegments(rack, ["c0"]).target?.id).toBe("chain0");
    expect(navigateRemainingSegments(rack, ["rc0"]).target?.id).toBe("rchain0");
  });
});

describe("resolveDrumPadFromPath - a pad that is no note", () => {
  beforeEach(() => {
    clearMockRegistry();
  });

  it("reports no chain count, since nothing was looked up", () => {
    registerKit(36);

    expect(resolveDrumPadFromPath(RACK_PATH, "Z9", [])).toStrictEqual({
      target: null,
      targetType: "chain",
    });
  });
});

describe("drumChainSegmentNamer - the ends of the note range", () => {
  beforeEach(() => {
    clearMockRegistry();
  });

  it("names the lowest pad by its note, not as the catch-all", () => {
    registerKit(0);

    expect(
      drumChainSegmentNamer(LiveAPI.from(`${RACK_PATH} chains 0`))(
        `${RACK_PATH} chains 0`,
        "0",
      ),
    ).toBe("pC-2/c0");
  });

  it("numbers a layer within its pad", () => {
    registerKit(38, 36, 36);

    const namer = drumChainSegmentNamer(LiveAPI.from(`${RACK_PATH} chains 2`));

    expect(namer(`${RACK_PATH} chains 2`, "2")).toBe("pC1/c1");
    expect(namer(`${RACK_PATH} chains 0`, "0")).toBe("pD1/c0");
  });

  it("falls back to the rack's index for a note past the range", () => {
    registerKit(200);

    expect(
      drumChainSegmentNamer(LiveAPI.from(`${RACK_PATH} chains 0`))(
        `${RACK_PATH} chains 0`,
        "0",
      ),
    ).toBe("c0");
  });
});

describe("warnRackRelativeDrumChainSpelling - what the model reads", () => {
  beforeEach(() => {
    clearMockRegistry();
  });

  it("gives the whole lesson", () => {
    registerKit(36);

    warnRackRelativeDrumChainSpelling(LiveAPI.from(`${RACK_PATH} chains 0`));

    expect(capturedWarnings()).toStrictEqual([
      "t0/d0/pC1/c0 is the preferred spelling for this drum chain: the pad's " +
        "pitch is the note that plays it, so paths line up with the notes in " +
        "a clip. A rack numbers its chains in creation order where a pad " +
        "numbers its own layers, so a rack-relative index names a different " +
        "chain as soon as a pad holds more than one.",
    ]);
  });
});

describe("drumPadPath", () => {
  beforeEach(() => {
    clearMockRegistry();
  });

  it("names a pad by its rack and its note", () => {
    registerMockObject("pad", {
      path: `${RACK_PATH} drum_pads 38`,
      type: "DrumPad",
      properties: { note: 38 },
    });

    expect(drumPadPath(LiveAPI.from(`${RACK_PATH} drum_pads 38`))).toBe(
      "t0/d0/pD1",
    );
  });
});

describe("nestedDrumRackHint - a drum rack is the kit itself", () => {
  beforeEach(() => {
    clearMockRegistry();
  });

  it("says nothing about a drum rack, even one holding another", () => {
    registerMockObject("rack", {
      path: RACK_PATH,
      type: "RackDevice",
      properties: { can_have_drum_pads: 1, chains: ["id", "chain0"] },
    });
    registerMockObject("chain0", {
      type: "DrumChain",
      properties: { devices: ["id", "inner"] },
    });
    registerMockObject("inner", {
      type: "RackDevice",
      properties: { can_have_drum_pads: 1, chains: [] },
    });

    expect(nestedDrumRackHint(RACK_PATH, "C1")).toBe("");
  });
});
