// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  type RegisteredMockObject,
  type RegisteredMockObjectOptions,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";

/**
 * Register track 0 with a Drum Rack at d0 holding one return chain.
 * @param chainMethods - Methods the return chain answers
 * @returns The return chain mock
 */
export function registerDrumRackReturnChain(
  chainMethods: RegisteredMockObjectOptions["methods"] = {},
): RegisteredMockObject {
  registerRackOnTrack({
    type: 1,
    can_have_chains: 1,
    can_have_drum_pads: 1,
    return_chains: children("rc0"),
  });

  return registerMockObject("rc0", {
    path: livePath.track(0).device(0).returnChain(0),
    type: "Chain",
    properties: { devices: [] },
    methods: chainMethods,
  });
}

/**
 * Register track 0 with a rack at d0.
 * @param properties - What the rack reports about itself
 */
export function registerRackOnTrack(properties: Record<string, unknown>): void {
  registerMockObject("t0", { path: livePath.track(0), type: "Track" });
  registerMockObject("rack", {
    path: livePath.track(0).device(0),
    type: "RackDevice",
    properties,
  });
}
