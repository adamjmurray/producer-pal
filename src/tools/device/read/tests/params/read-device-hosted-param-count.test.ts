// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Which hosted devices a read-device counts params for: counting costs a
// wrapper request, so only the devices read-device addresses get it.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  clearMockRegistry,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  type WrapperMessage,
  infoReply,
  installWrapper,
  registerWrapperDevice,
} from "#src/tools/device/tests/helpers/plugin-host-wrapper-fixtures.ts";
import { readOneDevice } from "../../read-device.ts";

const RACK = livePath.track(0).device(0);
const CHAIN = RACK.chain(0);

/** Counts each wrapper by its id, so two wrappers read differently. */
const countById = (request: WrapperMessage): WrapperMessage => ({
  success: true,
  total: request.deviceId === "wrapper-a" ? 543 : 12,
  params: [],
});

/**
 * Put an audio effect rack at t0/d0 whose first chain holds the given devices.
 * @param deviceIds - The chain's devices
 */
function registerRackWithChain(deviceIds: string[]): void {
  registerMockObject("rack-1", {
    path: RACK,
    type: "RackDevice",
    properties: {
      name: "Audio Effect Rack",
      class_display_name: "Audio Effect Rack",
      type: 2,
      can_have_chains: 1,
      can_have_drum_pads: 0,
      is_active: 1,
      parameters: [],
      chains: children("chain-1"),
      return_chains: [],
    },
  });
  registerMockObject("chain-1", {
    path: CHAIN,
    type: "Chain",
    properties: {
      name: "Chain",
      mute: 0,
      solo: 0,
      color: [],
      devices: children(...deviceIds),
    },
  });

  for (const [index, id] of deviceIds.entries()) {
    registerWrapperDevice({ id, path: String(CHAIN.device(index)) });
  }
}

describe("readOneDevice's paramCount on hosted devices", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearMockRegistry();
  });

  it("counts each hosted device of a chain it reads", () => {
    registerRackWithChain(["wrapper-a", "wrapper-b"]);
    installWrapper({ info: () => infoReply("Serum 2"), params: countById });

    const result = readOneDevice({ path: "t0/d0/c0" });
    const devices = result.devices as Record<string, unknown>[];

    expect(devices.map((device) => device.paramCount)).toStrictEqual([543, 12]);
  });

  it("sends no params request for a wrapper nested in a rack it reads", () => {
    registerRackWithChain(["wrapper-a"]);
    const heard = installWrapper({
      info: () => infoReply("Serum 2"),
      params: countById,
    });

    const result = readOneDevice({
      path: "t0/d0",
      include: ["chains"],
      maxDepth: 1,
    });
    const chains = result.chains as { devices: Record<string, unknown>[] }[];

    expect(chains[0]?.devices[0]).toStrictEqual({
      id: "wrapper-a",
      path: "t0/d0/c0/d0",
      type: "audio-effect: Serum 2",
      hosted: true,
    });
    expect(heard.map((request) => request.op)).not.toContain("params");
  });

  it("treats a blank paramSearch as none, giving the full count", () => {
    registerWrapperDevice({ id: "wrapper-a", path: String(RACK) });
    installWrapper({ info: () => infoReply("Serum 2"), params: countById });

    const result = readOneDevice({
      path: "t0/d0",
      include: ["params"],
      paramSearch: "  ",
    });

    expect(result.paramCount).toBe(543);
  });
});
