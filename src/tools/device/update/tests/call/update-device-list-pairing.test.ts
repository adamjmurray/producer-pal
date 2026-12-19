// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A comma-separated param pairs one entry per target, or is a single value for
// all of them. Anything else is refused by name before anything changes.

import { beforeEach, describe, expect, it } from "vitest";
import {
  children,
  livePath,
  registerMockObject,
  updateDevice,
} from "../update-device-test-helpers.ts";

describe("updateDevice — pairing lists with the targets", () => {
  beforeEach(() => {
    registerMockObject("track-0", {
      path: livePath.track(0),
      type: "Track",
      properties: { devices: children("src-0", "src-1") },
    });

    for (const [index, id] of ["src-0", "src-1"].entries()) {
      registerMockObject(id, {
        path: livePath.track(0).device(index),
        type: "Device",
      });
    }
  });

  it.each([
    ["name", { name: "A,B,C" }],
    ["color", { color: "#FF0000,#00FF00,#0000FF" }],
    ["mappedPitch", { mappedPitch: "C3,D3,E3" }],
    ["sendReturn", { sendReturn: "A,B,C", sendGainDb: 0 }],
    ["preset", { preset: "a,b,c" }],
  ])(
    "names %s when it has more entries than there are devices",
    (param, args) => {
      expect(() => updateDevice({ id: "src-0,src-1", ...args })).toThrow(
        `id names 2 entries but ${param} names 3 entries`,
      );
    },
  );

  it("names toPath when it has fewer destinations than there are devices", () => {
    expect(() => updateDevice({ id: "src-0,src-1", toPath: "t1/d+" })).toThrow(
      "toPath names 1 destination but the call names 2 targets",
    );
  });
});
