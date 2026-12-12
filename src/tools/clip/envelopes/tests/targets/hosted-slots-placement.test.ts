// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Which slot of a wrapper a hosted param is placed on, asked of the placer
// directly.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearMockRegistry } from "#src/test/mocks/mock-registry.ts";
import { hostedSlots } from "#src/tools/clip/envelopes/hosted/hosted-slots.ts";
import {
  answerAsWrapper,
  answerRoutes,
  FULL_BANK,
  heardOp,
  setupTrack,
} from "./hosted-envelope-test-helpers.ts";

vi.mock(
  import("#src/live-api-adapter/protocols/node-request-v8-protocol.ts"),
  () => ({
    requestNode: vi.fn(),
    handleNodeResponse: vi.fn(),
  }),
);

const TARGET = {
  devicePath: "t0/d0",
  deviceId: "device-123",
  remotePath: "d0",
  index: 206,
};

/**
 * Start a placer for the clip's own track.
 * @returns The placer
 */
function placer(): ReturnType<typeof hostedSlots> {
  return hostedSlots({
    track: { kind: "regular", index: 0 },
    deadline: null,
    manage: true,
  });
}

describe("hostedSlots - choosing a slot", () => {
  beforeEach(() => {
    clearMockRegistry();
    answerRoutes();
  });

  it("maps the last slot when it is the only one free", async () => {
    setupTrack();

    const wrapper = answerAsWrapper(FULL_BANK.slice(0, 3));
    const placed = await placer().place(TARGET, false);

    expect(heardOp(wrapper, "map")).toStrictEqual([
      { deviceId: "device-123", op: "map", slot: 4, index: 206 },
    ]);
    expect(placed).toStrictEqual({
      ok: true,
      target: { device: "d0", parameter: 4 },
      mapped: 'mapped to slot "Slot 004"',
    });
  });

  it("takes over the lowest mapped slot, whatever order the wrapper lists them in", async () => {
    setupTrack();

    const wrapper = answerAsWrapper(FULL_BANK.toReversed());
    const placed = await placer().place(TARGET, false);

    expect(heardOp(wrapper, "map")).toStrictEqual([
      { deviceId: "device-123", op: "map", slot: 1, index: 206 },
    ]);
    expect(placed).toStrictEqual(
      expect.objectContaining({
        mapped:
          'mapped to slot "Slot 001" (it drove "Cutoff", which had no automation left)',
      }),
    );
  });

  it("keeps a param on the slot it was just mapped to", async () => {
    setupTrack();

    const wrapper = answerAsWrapper();
    const slots = placer();
    const first = await slots.place(TARGET, false);
    const second = await slots.place(TARGET, false);

    expect(heardOp(wrapper, "map")).toHaveLength(1);
    expect(second).toStrictEqual({
      ok: true,
      target: { device: "d0", parameter: 1 },
    });
    expect(first).toStrictEqual(
      expect.objectContaining({
        ok: true,
        target: { device: "d0", parameter: 1 },
      }),
    );
  });
});
