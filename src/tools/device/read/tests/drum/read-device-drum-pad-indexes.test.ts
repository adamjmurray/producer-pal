// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// The chain and device numbers a drum pad path walks down. The path grammar
// only lets digits through, so these call the reader as a caller that skipped
// the grammar would.

import { describe, expect, it } from "vitest";
import { readDrumPadByPath } from "../../helpers/drum-pad-reading.ts";
import { type ReadOptions } from "../../helpers/read-device-options.ts";
import { setupDrumPadMocks } from "./read-device-drum-mocks.ts";

const OPTIONS: ReadOptions = {
  includeChains: true,
  includeReturnChains: false,
  includeDrumPads: true,
  includeDrumMap: false,
  includeParams: false,
  includeParamValues: false,
  includeSample: false,
  includeOptions: false,
  includeActions: false,
  chainsHidden: false,
  maxDepth: 1,
};

/**
 * Read a path below the C1 pad of a rack holding one chain with one device.
 * @param segments - The path segments after the pad
 * @returns The read, or throws
 */
function readBelowPad(segments: string[]): Record<string, unknown> {
  setupDrumPadMocks({
    padIds: ["pad-36"],
    padProperties: {
      "pad-36": { note: 36, name: "Kick", chainIds: ["chain-1"] },
    },
    chainProperties: {
      "chain-1": { name: "Layer 1", deviceIds: ["device-1"] },
    },
    deviceProperties: {
      "device-1": { name: "Simpler", class_display_name: "Simpler", type: 1 },
    },
  });

  return readDrumPadByPath(
    "live_set tracks 1 devices 0",
    "C1",
    segments,
    `t1/d0/pC1/${segments.join("/")}`,
    OPTIONS,
  );
}

describe("readDrumPadByPath — chain and device numbers", () => {
  it.each(["cx", "c-1"])("refuses the chain segment %s", (segment) => {
    expect(() => readBelowPad([segment])).toThrow(
      `Invalid chain index in path: t1/d0/pC1/${segment}`,
    );
  });

  it.each(["dx", "d-1"])("refuses the device segment %s", (segment) => {
    expect(() => readBelowPad(["c0", segment])).toThrow(
      `Invalid device index in path: t1/d0/pC1/c0/${segment}`,
    );
  });
});
