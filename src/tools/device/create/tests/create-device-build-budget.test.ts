// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Budget test for a batch device build.
//
// Building a kit or a multi-chain rack in one call is the recommended usage,
// and every path in that batch climbs the same prefix. Each path used to
// re-resolve the track and the rack, and each created device was built twice.
//
// These count resolutions rather than asserting output: the results were always
// right, only the price was wrong.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { resolves } from "#src/live-api-adapter/tests/objects/build-budget-resolves.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import { createDevice } from "#src/tools/device/create/create-device.ts";
import {
  type DrumKitFixture,
  registerChainRack,
  registerDrumKit,
} from "#src/tools/device/tests/helpers/device-rack-fixtures.ts";

vi.mock(import("#src/shared/max/v8-max-console.ts"), () => ({
  emitWarning: vi.fn(),
}));

const CHAINS = 8;

/** A track holding one rack of CHAINS empty chains. */
function setupRack(): void {
  registerChainRack({
    trackIndex: 0,
    rackId: "rack",
    chainIds: Array.from({ length: CHAINS }, (_, i) => `chain${String(i)}`),
    trackMethods: { insert_device: () => ["id", "newdev"] },
    chainOptions: () => ({
      properties: { devices: children() },
      methods: { insert_device: () => ["id", "newdev"] },
    }),
  });

  registerMockObject("newdev", {
    path: livePath.track(0).device(0).chain(0).device(0),
  });
}

const PAD_NOTES = ["C1", "D1", "E1", "F1"];
const PAD_NOTES_8 = ["C1", "D1", "E1", "F1", "G1", "A1", "B1", "C2"];

const SMALL_KIT: DrumKitFixture = {
  trackIndex: 1,
  kitId: "kit",
  padIdPrefix: "pad",
  chainIds: PAD_NOTES.map((_, i) => `kitchain${String(i)}`),
};

// A second kit on its own track, so its build budget can be checked
// independently of the 4-pad one.
const BIG_KIT: DrumKitFixture = {
  trackIndex: 2,
  kitId: "bigkit",
  padIdPrefix: "bigpadid",
  chainIds: PAD_NOTES_8.map((_, i) => `bigkitchain${String(i)}`),
};

/**
 * Register a Drum Rack whose pads already carry a chain each.
 * @param kit - Which kit to build
 */
function setupKit(kit: DrumKitFixture): void {
  registerDrumKit({
    ...kit,
    chainOptions: () => ({
      methods: { insert_device: () => ["id", "newdev"] },
    }),
  });
}

describe("createDevice build budget", () => {
  beforeEach(setupRack);

  it("resolves the shared prefix once for the whole batch", async () => {
    const paths = Array.from(
      { length: CHAINS },
      (_, i) => `t0/d0/c${String(i)}`,
    );

    await createDevice({ device: "Operator", path: paths.join(",") });

    // The track and the rack are the same objects for every path. CHAINS times
    // this many means each path re-walked the prefix. The track is built once
    // more after the writes, to ask whether it is frozen.
    expect(resolves("live_set tracks *")).toBe(2);
    expect(resolves("live_set tracks * devices *")).toBe(1);

    // One chain each, and one object per created device rather than two.
    expect(resolves("live_set tracks * devices * chains *")).toBe(CHAINS);
    expect(resolves("id newdev")).toBe(CHAINS);
  });

  it("builds one object for a single created device, not two", async () => {
    await createDevice({ device: "Operator", path: "t0/d0/c0" });

    expect(resolves("id newdev")).toBe(1);
  });

  // Building a kit in one call is the recommended usage, and every pad path
  // used to resolve the rack twice over.
  it("resolves the rack once for a whole kit of pad paths", async () => {
    setupKit(SMALL_KIT);

    await createDevice({
      device: "Reverb",
      path: PAD_NOTES.map((note) => `t1/d0/p${note}`).join(","),
    });

    expect(resolves("live_set tracks * devices *")).toBe(1);
  });

  // Order validation reads a drum rack's pad-relative paths too. Without its
  // own per-rack memo, it rescanned every chain on the rack once per pad named
  // (16 extra chain builds for this 4-pad kit), on top of what actually
  // creating each device already costs.
  it("reads a kit's chains once for order validation, not once per pad", async () => {
    setupKit(SMALL_KIT);

    await createDevice({
      device: "Reverb",
      path: PAD_NOTES.map((note) => `t1/d0/p${note}`).join(","),
    });

    // One rack-wide scan for validation (4 chains), on top of whatever the
    // actual inserts already cost — not another 4 x 4 = 16 chain builds for
    // validation alone, which is what a rescan per pad would add.
    expect(resolves("id kitchain*")).toBe(20);
  });

  it("reads an 8-pad kit's chains once for order validation, not once per pad", async () => {
    setupKit(BIG_KIT);

    await createDevice({
      device: "Reverb",
      path: PAD_NOTES_8.map((note) => `t2/d0/p${note}`).join(","),
    });

    // Same shape as the 4-pad case, scaled up: one rack-wide scan of 8 chains
    // for validation, not 8 x 8 = 64 chain builds for validation alone.
    expect(resolves("id bigkitchain*")).toBe(72);
  });
});
