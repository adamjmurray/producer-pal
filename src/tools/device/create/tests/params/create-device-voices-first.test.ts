// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  clearMockRegistry,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { createDevice } from "../../create-device.ts";
import { registerInsertTrack } from "./insert-track-fixtures.ts";

describe("createDevice - a Simpler's voices", () => {
  beforeEach(() => {
    clearMockRegistry();
  });

  it("is written before the other params, and answered in place", async () => {
    registerInsertTrack({
      type: "Device",
      properties: {
        class_display_name: "Simpler",
        voices: 8,
        parameters: children("volume"),
      },
    });

    const volume = registerMockObject("volume", {
      properties: {
        name: "Volume",
        original_name: "Volume",
        is_quantized: 0,
        is_enabled: 1,
        state: 0,
        value: 0.5,
        min: 0,
        max: 1,
        canonical_parent: children("new-device"),
      },
      methods: { str_for_value: (value: unknown) => Number(value).toFixed(2) },
    });

    const result = await createDevice({
      deviceName: "Simpler",
      path: "t0/d+",
      params: [
        { name: "Volume", value: "0.2" },
        { name: "voices", value: "8" },
      ],
    });
    const { set } = LiveAPI.from("id new-device");

    expect(set).toHaveBeenCalledWith("voices", 8);
    expect(volume.set).toHaveBeenCalledWith("value", 0.2);
    expect(set).toHaveBeenCalledBefore(volume.set);
    expect(result).toStrictEqual({
      id: "new-device",
      path: "t0/d0",
      params: [
        { id: "volume", name: "Volume" },
        { name: "voices", value: 8 },
      ],
    });
  });
});
