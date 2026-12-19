// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import { envelopeDevice, mixerParameter } from "../clip-envelopes.ts";

const track = (): LiveAPI => {
  registerMockObject("track-0", { path: livePath.track(0) });

  return LiveAPI.from(livePath.track(0));
};

describe("mixerParameter", () => {
  it.each([
    ["volume", "volume"],
    ["pan", "panning"],
    ["send1", "sends 1"],
    ["send12", "sends 12"],
  ])("names the %s parameter", (name, child) => {
    expect(mixerParameter(track(), name)?.path).toBe(
      `${livePath.track(0)} mixer_device ${child}`,
    );
  });

  it.each([
    ["a name that is no mixer parameter", "cutoff"],
    ["no name", undefined],
    ["a send with something before it", "xsend1"],
    ["a send with something after it", "send1x"],
  ])("finds nothing for %s", (_, name) => {
    expect(mixerParameter(track(), name)).toBeNull();
  });
});

describe("envelopeDevice", () => {
  it("walks devices, chains and return chains of any index", () => {
    expect(envelopeDevice(track(), "d10/c11/rc12/d13")?.path).toBe(
      "live_set tracks 0 devices 10 chains 11 return_chains 12 devices 13",
    );
  });

  it.each([
    ["a segment with something before it", "xd0"],
    ["a segment with something after it", "d0x"],
    ["a segment that is no device or chain", "x0"],
    ["a good segment then a bad one", "d0/x1"],
  ])("finds nothing for %s", (_label, path) => {
    expect(envelopeDevice(track(), path)).toBeNull();
  });
});
