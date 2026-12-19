// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// What chain auto-creation leaves behind and what it refuses to start.

import "#src/live-api-adapter/live-api-extensions.ts";

import { beforeEach, describe, expect, it } from "vitest";
import {
  beginLiveApiScope,
  endLiveApiScope,
} from "#src/live-api-adapter/live-api-release.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  beginWarningCapture,
  mayHaveChanged,
} from "#src/shared/max/v8-warning-capture.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  clearMockRegistry,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { requireDeviceContainer } from "#src/tools/shared/validation/helpers/object-paths.ts";
import { parseObjectPath } from "#src/tools/shared/validation/object-path.ts";
import {
  appendChain,
  resolveContainerWithAutoCreate,
  resolveOrCreateDrumPadChain,
} from "../../chain-auto-creation.ts";
import { chainsForInNote } from "../../path/device-drumpad-navigation.ts";

const DEVICE_PATH = "live_set tracks 0 devices 0";

/**
 * Register a Drum Rack whose insert_chain adds a chain that arrives on note 36.
 * @param existing - Chains the rack already holds
 * @returns The rack mock
 */
function registerGrowingDrumRack(
  existing = 0,
): ReturnType<typeof registerMockObject> {
  const chainIds = children();

  for (let i = 0; i < existing; i++) {
    chainIds.push("id", `old-${String(i)}`);
    registerMockObject(`old-${String(i)}`, {
      type: "DrumChain",
      properties: { in_note: 36 },
    });
  }

  for (let i = 0; i < 20; i++) {
    registerMockObject(`new-${String(i)}`, {
      type: "DrumChain",
      properties: { in_note: 36 },
    });
  }

  let made = 0;

  return registerMockObject("drum-rack", {
    path: DEVICE_PATH,
    type: "RackDevice",
    properties: { chains: chainIds, can_have_drum_pads: 1 },
    methods: {
      insert_chain: () => {
        const id = `new-${String(made++)}`;

        chainIds.push("id", id);

        return ["id", id];
      },
    },
  });
}

describe("appendChain", () => {
  beforeEach(() => {
    clearMockRegistry();
  });

  it("shows the chain it added to a read of the rack's chains made just before", () => {
    registerGrowingDrumRack();
    beginLiveApiScope();

    try {
      const rack = LiveAPI.from(DEVICE_PATH);

      expect(chainsForInNote(rack, 36)).toHaveLength(0);
      expect(appendChain(rack)).not.toBeNull();
      expect(chainsForInNote(rack, 36)).toHaveLength(1);
    } finally {
      endLiveApiScope();
    }
  });
});

describe("a drum pad chain made for a path", () => {
  beforeEach(() => {
    clearMockRegistry();
  });

  it("counts as a change to the Set, whatever the call then does", () => {
    registerGrowingDrumRack();

    const capture = beginWarningCapture();

    resolveOrCreateDrumPadChain(LiveAPI.from(DEVICE_PATH), "C1", []);

    expect(mayHaveChanged(capture)).toBe(true);
  });

  it("is not made for a nested pad that has nothing to nest under", () => {
    const rack = registerGrowingDrumRack();

    expect(
      resolveOrCreateDrumPadChain(LiveAPI.from(DEVICE_PATH), "C1", ["pD1"]),
    ).toBeNull();
    expect(rack.call).not.toHaveBeenCalledWith("insert_chain");
  });

  it("is not made for a segment that is neither a chain nor a device", () => {
    const rack = registerGrowingDrumRack(1);

    expect(
      resolveOrCreateDrumPadChain(LiveAPI.from(DEVICE_PATH), "C1", ["3"]),
    ).toBeNull();
    expect(rack.call).not.toHaveBeenCalledWith("insert_chain");
  });
});

describe("a path that fails on its first chain", () => {
  beforeEach(() => {
    clearMockRegistry();
  });

  it("lists no chains as made", () => {
    registerMockObject("track-0", { path: livePath.track(0), type: "Track" });
    registerMockObject("rack", {
      path: DEVICE_PATH,
      type: "RackDevice",
      properties: { chains: [], can_have_chains: 1, can_have_drum_pads: 0 },
      methods: { insert_chain: () => 1 },
    });

    const created: string[] = [];
    const { root, segments } = requireDeviceContainer(
      parseObjectPath("t0/d0/c0"),
    );

    expect(() =>
      resolveContainerWithAutoCreate(
        root,
        segments.filter(
          (segment) =>
            segment.kind !== "drum-pad" && segment.kind !== "device-by-type",
        ),
        "t0/d0/c0",
        created,
      ),
    ).toThrow("Failed to create chain 1/1");
    expect(created).toStrictEqual([]);
  });
});
