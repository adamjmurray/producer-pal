// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A pad copy named twice for the same pad: the later one wins, and copy_pad runs
// once, since it layers and a second run would double the chains.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { duplicate } from "#src/tools/actions/duplicate/duplicate.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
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

const RACK_PATH = String(livePath.track(0).device(0));

/**
 * Register a pad holding the given chains.
 * @param note - MIDI note of the pad
 * @param chainIds - Chain ids on it
 */
function registerPad(note: number, chainIds: string[]): void {
  for (const chainId of chainIds) {
    registerMockObject(chainId, {
      path: `${RACK_PATH} chains ${chainId}`,
      type: "DrumChain",
    });
  }

  registerMockObject(`pad${note}`, {
    path: `${RACK_PATH} drum_pads ${note}`,
    type: "DrumPad",
    properties: { note: [note], chains: children(...chainIds) },
  });
}

/**
 * A kick on C1 and empty D1 and E1 pads that a copy fills.
 * @returns The rack mock
 */
function registerKit(): ReturnType<typeof registerMockObject> {
  registerPad(36, ["kick"]);
  registerPad(38, []);
  registerPad(40, []);

  const rack = registerMockObject("rack", {
    path: RACK_PATH,
    type: "RackDevice",
    properties: {
      can_have_drum_pads: [1],
      has_drum_pads: [1],
      drum_pads: children("pad36", "pad38", "pad40"),
    },
  });

  rack.call.mockImplementation((method: string, ...args: unknown[]) => {
    if (method === "copy_pad") {
      registerPad(args[1] as number, ["kickCopy"]);
    }

    return ["id", 0];
  });

  return rack;
}

describe("duplicate - drum pad named twice for one pad", () => {
  beforeEach(() => {
    clearMockRegistry();
    vi.clearAllMocks();
  });

  it.each([
    { what: "the same spelling", toPath: "t0/d0/pD1,t0/d0/pD1" },
    { what: "two spellings of one pad", toPath: "t0/d0/pD1,t0/d0/pd1" },
  ])(
    "copies once and skips the earlier entry for $what",
    async ({ toPath }) => {
      const rack = registerKit();

      const result = await duplicate({ type: "drum-pad", id: "pad36", toPath });

      expect(rack.call).toHaveBeenCalledTimes(1);
      expect(rack.call).toHaveBeenCalledWith("copy_pad", 36, 38);
      expect(result).toStrictEqual([
        {
          path: toPath.split(",")[0],
          detail: `named again as "${toPath.split(",")[1]}" later in this call`,
        },
        { id: "pad38", path: "t0/d0/pD1" },
      ]);
    },
  );

  it("still copies to a different pad as well", async () => {
    const rack = registerKit();
    const result = await duplicate({
      type: "drum-pad",
      id: "pad36",
      toPath: "t0/d0/pD1,t0/d0/pE1,t0/d0/pD1",
    });

    expect(rack.call).toHaveBeenCalledTimes(2);
    expect(result).toStrictEqual([
      {
        path: "t0/d0/pD1",
        detail: 'named again as "t0/d0/pD1" later in this call',
      },
      { id: "pad40", path: "t0/d0/pE1" },
      { id: "pad38", path: "t0/d0/pD1" },
    ]);
  });
});
