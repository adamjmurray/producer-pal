// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// What a drum rack's pads read, and pass down, for each combination of what the
// caller asked to see.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { STATE } from "#src/tools/constants.ts";
import { deviceHasInstrument } from "../chain-info.ts";
import {
  drumPadChainSummary,
  drumPadPitch,
  processDrumPads,
  updateDrumPadSoloStates,
} from "../pads/drum-pads-from-chains.ts";

// The chain builders echo their options and a test-only `_state` marker, as the
// sibling suite's mock does; "active" is STATE.ACTIVE spelled out because a
// vi.mock factory is hoisted above the imports.
vi.mock(import("../chain-info.ts"), () => ({
  buildChainInfo: vi.fn((chain, options) => ({
    name: chain.getName(),
    ...(chain._state !== undefined ? { state: chain._state } : {}),
    ...options,
  })),
  computeState: vi.fn((chain) => chain._state ?? "active"),
  deviceHasInstrument: vi.fn((device) => device.instrument === true),
}));

interface MockDevice {
  instrument?: boolean;
}

/**
 * A drum chain on a pad.
 * @param inNote - The pad's note
 * @param devices - What the chain holds
 * @param state - The chain's mute/solo state marker
 * @returns The chain
 */
function drumChain(
  inNote: number,
  devices: MockDevice[] = [],
  state?: string,
): LiveAPI {
  return {
    _state: state,
    getName: () => `Pad ${String(inNote)}`,
    getProperty: (property: string) => (property === "in_note" ? inNote : null),
    getChildren: (child: string) => (child === "devices" ? devices : []),
    getChildCount: (child: string) =>
      child === "devices" ? devices.length : 0,
    someChild: (child: string, predicate: (device: MockDevice) => boolean) =>
      child === "devices" && devices.some(predicate),
  } as unknown as LiveAPI;
}

/**
 * A drum rack holding chains and no pads of its own.
 * @param chains - The rack's chains
 * @returns The rack
 */
function rack(...chains: LiveAPI[]): LiveAPI {
  return {
    path: "live_set tracks 0 devices 0",
    getChildren: (child: string) => (child === "chains" ? chains : []),
    getChildIds: () => [],
  } as unknown as LiveAPI;
}

interface PadInfo {
  state?: string;
  hasInstrument?: boolean;
  chains: Record<string, unknown>[];
}

interface PadsInfo {
  drumPads: PadInfo[];
}

type ReadDevice = (
  device: LiveAPI,
  options: Record<string, unknown>,
) => Record<string, unknown>;

/**
 * Read a rack's pads.
 * @param device - The rack
 * @param options - What to read
 * @param options.includeChains - Whether pads list their chains
 * @param options.includeDrumPads - Whether the rack lists its pads
 * @param options.depth - How far down the read already is
 * @returns The rack's info and the device reader it was given
 */
function readPads(
  device: LiveAPI,
  { includeChains = true, includeDrumPads = true, depth = 0 } = {},
): { info: PadsInfo; readDevice: ReturnType<typeof vi.fn> } {
  const info = { drumPads: [] } as PadsInfo;
  const readDevice = vi.fn(() => ({ type: "instrument: Simpler" }));

  processDrumPads(
    device,
    info as unknown as Record<string, unknown>,
    includeChains,
    includeDrumPads,
    depth,
    2,
    readDevice as unknown as ReadDevice,
  );

  return { info, readDevice };
}

describe("drumPadPitch", () => {
  it("names the lowest note, and the catch-all by its asterisk", () => {
    expect(drumPadPitch(0)).toBe("C-2");
    expect(drumPadPitch(-1)).toBe("*");
  });

  it("names no pitch for a note past the range", () => {
    expect(drumPadPitch(200)).toBeNull();
  });
});

describe("drumPadChainSummary", () => {
  it("says nothing of a chain that is on, and names the state of one that is not", () => {
    expect(drumPadChainSummary(drumChain(36))).toStrictEqual({
      name: "Pad 36",
      _hasInstrument: false,
    });
    expect(drumPadChainSummary(drumChain(36, [], STATE.MUTED))).toStrictEqual({
      name: "Pad 36",
      state: STATE.MUTED,
      _hasInstrument: false,
    });
  });
});

describe("updateDrumPadSoloStates", () => {
  it("mutes every pad but the soloed one, and says why", () => {
    const pads = [
      { pitch: "C1", state: STATE.SOLOED },
      { pitch: "D1", state: STATE.MUTED },
      { pitch: "E1" },
    ];

    updateDrumPadSoloStates(pads);

    expect(pads.map((pad) => pad.state)).toStrictEqual([
      STATE.SOLOED,
      STATE.MUTED_ALSO_VIA_SOLO,
      STATE.MUTED_VIA_SOLO,
    ]);
  });
});

describe("processDrumPads", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows a pad another pad's solo mutes", () => {
    const { info } = readPads(
      rack(drumChain(36, [], STATE.SOLOED), drumChain(38)),
      {
        includeChains: false,
      },
    );

    expect(info.drumPads.map((pad) => pad.state)).toStrictEqual([
      STATE.SOLOED,
      STATE.MUTED_VIA_SOLO,
    ]);
  });

  it("counts a pad's chains only when it does not list them", () => {
    const device = rack(drumChain(36), drumChain(36));

    expect(readPads(device).info.drumPads[0]).not.toHaveProperty("chainCount");
    expect(
      readPads(device, { includeChains: false }).info.drumPads[0],
    ).toHaveProperty("chainCount", 2);
  });

  describe("what it asks of the devices in a chain", () => {
    it("reads them for a pad that lists its chains, without a sample or automation", () => {
      const device = { instrument: true };
      const { readDevice } = readPads(rack(drumChain(36, [device])));

      expect(readDevice).toHaveBeenCalledWith(
        device,
        expect.objectContaining({
          includeSample: false,
          chainAutomation: false,
        }),
      );
    });

    it.each([
      ["pads without their chains", { includeChains: false }],
      ["chains without their pads", { includeDrumPads: false }],
    ])("leaves them unread for %s", (_, options) => {
      const { readDevice } = readPads(
        rack(drumChain(36, [{ instrument: true }])),
        options,
      );

      expect(readDevice).not.toHaveBeenCalled();
    });

    it("counts them instead of reading them at the depth limit", () => {
      const { info, readDevice } = readPads(
        rack(drumChain(36, [{ instrument: true }, {}])),
        { depth: 2 },
      );

      expect(readDevice).not.toHaveBeenCalled();
      expect(info.drumPads[0]?.chains[0]).toStrictEqual(
        expect.objectContaining({ deviceCount: 2, showAutomation: false }),
      );
    });

    it("reads them one level short of the limit", () => {
      const { readDevice } = readPads(
        rack(drumChain(36, [{ instrument: true }])),
        {
          depth: 1,
        },
      );

      expect(readDevice).toHaveBeenCalledTimes(1);
    });
  });

  describe("whether a pad has an instrument", () => {
    it("is yes when any one device of the chain is one", () => {
      const { info } = readPads(
        rack(drumChain(36, [{}, { instrument: true }])),
      );

      expect(info.drumPads[0]?.hasInstrument).toBeUndefined();
    });

    it("is no when none is", () => {
      const { info } = readPads(rack(drumChain(36, [{}, {}])));

      expect(info.drumPads[0]?.hasInstrument).toBe(false);
    });

    it("is read the same at the depth limit", () => {
      const { info } = readPads(
        rack(drumChain(36, [{}, { instrument: true }])),
        {
          depth: 2,
        },
      );

      expect(info.drumPads[0]?.hasInstrument).toBeUndefined();
      expect(vi.mocked(deviceHasInstrument)).toHaveBeenCalled();
    });
  });
});
