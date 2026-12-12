// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Which chain a device came from, and when its mixer follows it or is left.

import "#src/live-api-adapter/live-api-extensions.ts";

import { beforeEach, describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { capturedWarnings } from "#src/shared/max/v8-warning-capture.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  clearMockRegistry,
  mockNonExistentObjects,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  chainMixerToCarry,
  noteChainMixerLeftBehind,
  sourceChain,
} from "../chain-mixer-carry.ts";
import {
  chainApi,
  chainPath,
  rackPath,
  registerChainWithMixer,
} from "./chain-mixer-test-helpers.ts";

describe("sourceChain", () => {
  beforeEach(() => {
    clearMockRegistry();
    mockNonExistentObjects();
  });

  it("is null for a device straight on a track", () => {
    registerMockObject("track", { path: livePath.track(0), type: "Track" });
    registerMockObject("device", { path: livePath.track(0).device(3) });

    expect(sourceChain(LiveAPI.from(livePath.track(0).device(3)))).toBeNull();
  });

  it("finds a chain whose index has two digits, for a device that does too", () => {
    registerMockObject("chain", {
      path: rackPath.chain(12),
      type: "Chain",
    });

    registerMockObject("device", { path: rackPath.chain(12).device(12) });

    expect(sourceChain(LiveAPI.from(rackPath.chain(12).device(12)))?.path).toBe(
      String(rackPath.chain(12)),
    );
  });

  it("is null for a chain that is not there", () => {
    registerMockObject("device", { path: rackPath.chain(2).device(0) });

    expect(sourceChain(LiveAPI.from(rackPath.chain(2).device(0)))).toBeNull();
  });
});

describe("a device that leaves a chain with a trim", () => {
  const devicePath = chainPath.device(0);

  beforeEach(() => {
    clearMockRegistry();
    registerMockObject("device-1", { path: devicePath, type: "SimplerDevice" });
  });

  it("leaves nothing behind in the chain it stays in", () => {
    registerChainWithMixer({ gainDb: -15 });

    noteChainMixerLeftBehind(chainApi(), chainApi());

    expect(capturedWarnings()).toStrictEqual([]);
  });

  it("points a pad's chain at the pad move only for another pad", () => {
    registerChainWithMixer({ gainDb: -15 });
    registerMockObject("plain-chain", {
      path: rackPath.chain(2),
      type: "Chain",
    });

    noteChainMixerLeftBehind(chainApi(), LiveAPI.from(rackPath.chain(2)));

    expect(capturedWarnings()).toStrictEqual([
      'chain "Snare" t0/d0/c1 (id chain-1) trim (gainDb -15) stays behind — reapply on the destination chain with update-device gainDb/pan/sends',
    ]);
  });
});

describe("chainMixerToCarry", () => {
  beforeEach(() => {
    clearMockRegistry();
  });

  /**
   * Register an empty chain beside the source chain, with no mixer of its own.
   * @param type - Its Live type
   */
  function registerEmptyChain(type = "DrumChain" as const): void {
    registerMockObject("dest-chain", {
      path: rackPath.chain(2),
      type,
      properties: { devices: children() },
    });
  }

  it("carries a trim onto an empty chain of the same rack", () => {
    registerChainWithMixer({ gainDb: -15 });
    registerEmptyChain();

    expect(
      chainMixerToCarry(chainApi(), LiveAPI.from(rackPath.chain(2))),
    ).toStrictEqual({
      mixer: { gainDb: -15 },
      from: 'chain "Snare" t0/d0/c1 (id chain-1)',
    });
  });

  it("carries nothing from a chain whose mixer is at its defaults", () => {
    registerChainWithMixer();
    registerEmptyChain();

    expect(
      chainMixerToCarry(chainApi(), LiveAPI.from(rackPath.chain(2))),
    ).toBeNull();
  });

  it("carries nothing onto the chain it came from", () => {
    registerChainWithMixer({ gainDb: -15 });

    expect(chainMixerToCarry(chainApi(), chainApi())).toBeNull();
  });

  it("carries nothing onto a track, which has no chain fader", () => {
    registerChainWithMixer({ gainDb: -15 });
    registerMockObject("track", {
      path: livePath.track(0),
      type: "Track",
      properties: { devices: children() },
    });

    expect(
      chainMixerToCarry(chainApi(), LiveAPI.from(livePath.track(0))),
    ).toBeNull();
  });
});
