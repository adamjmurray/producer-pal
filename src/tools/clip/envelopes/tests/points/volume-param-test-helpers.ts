// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  type RegisteredMockObject,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";

/**
 * Register track 0's volume over raw 0..1, reading `label(raw)`.
 * @param label - What the fader shows at a raw value
 * @returns The registered param
 */
export function registerVolumeParam(
  label: (raw: number) => string,
): RegisteredMockObject {
  return registerMockObject("volume", {
    type: "DeviceParameter",
    path: `${livePath.track(0).mixerDevice()} volume`,
    properties: {
      name: "Track Volume",
      original_name: "Track Volume",
      is_quantized: 0,
      value: 0.5,
      min: 0,
      max: 1,
    },
    methods: { str_for_value: (raw: unknown) => label(Number(raw)) },
  });
}
