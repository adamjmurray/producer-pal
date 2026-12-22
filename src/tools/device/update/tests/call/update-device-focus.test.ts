// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import { setupSelectMock } from "#src/test/focus-test-helpers.ts";
import { mockNonExistentObjects } from "#src/test/mocks/mock-registry.ts";
import { updateDevice } from "../../update-device.ts";
import {
  children,
  livePath,
  registerMockObject,
  registerTrackDevices,
  writesThroughSets,
} from "../update-device-test-helpers.ts";
import "#src/live-api-adapter/live-api-extensions.ts";

vi.mock(import("#src/tools/session/select.ts"), () => ({
  select: vi.fn(),
}));

describe("updateDevice - focus functionality", () => {
  const selectMock = setupSelectMock();

  beforeEach(() => {
    mockNonExistentObjects();

    registerTrackDevices("123", "456", "789");
  });

  it("should select device and show device detail when focus=true", () => {
    updateDevice({ id: "123", name: "Test", focus: true });

    expect(selectMock.get()).toHaveBeenCalledWith({
      id: "123",
      detailView: "device",
    });
  });

  it("should select last device when focus=true with multiple devices", () => {
    // Three devices so "last" (789) is distinct from index +1 (456): pins
    // result.at(-1), not a coincidental two-element match.
    updateDevice({ id: "123,456,789", name: "Test", focus: true });

    expect(selectMock.get()).toHaveBeenCalledWith({
      id: "789",
      detailView: "device",
    });
    expect(selectMock.get()).toHaveBeenCalledTimes(1);
  });

  it("should select the pad the chains landed on when a pad moves", () => {
    const rack = livePath.track(0).device(0);

    registerMockObject("rack", {
      path: rack,
      type: "RackDevice",
      properties: {
        can_have_drum_pads: 1,
        chains: children("chain-0"),
        drum_pads: children("pad-36", "pad-38"),
      },
    });

    for (const note of [36, 38]) {
      registerMockObject(`pad-${note}`, {
        path: rack.drumPad(note),
        type: "DrumPad",
        properties: { note },
      });
    }

    writesThroughSets(
      registerMockObject("chain-0", {
        path: rack.chain(0),
        type: "DrumChain",
        properties: { in_note: 36 },
      }),
    );

    updateDevice({ path: "t0/d0/pC1", toPath: "t0/d0/pD1", focus: true });

    expect(selectMock.get()).toHaveBeenCalledExactlyOnceWith({
      id: "pad-38",
      detailView: "device",
    });
  });

  it("should not call select when nothing was written", () => {
    // Two ids so the misses come back as skipped entries rather than throwing:
    // focusing one would name an object the call never reached.
    updateDevice({ id: "nope-1,nope-2", name: "Test", focus: true });

    expect(selectMock.get()).not.toHaveBeenCalled();
  });

  it("should not call select when focus=false", () => {
    updateDevice({ id: "123", name: "Test", focus: false });

    expect(selectMock.get()).not.toHaveBeenCalled();
  });

  it("should not call select when focus is omitted", () => {
    updateDevice({ id: "123", name: "Test" });

    expect(selectMock.get()).not.toHaveBeenCalled();
  });
});
