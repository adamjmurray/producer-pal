// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  mockNonExistentObjects,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  parseHostedTarget,
  resolveHostedTarget,
} from "#src/tools/clip/envelopes/hosted/hosted-envelope-target.ts";

describe("parseHostedTarget", () => {
  it.each([
    ["t12/d10/h56", "t12/d10", 56],
    ["rt12/d1/h5", "rt12/d1", 5],
    ["mt/d0/h5", "mt/d0", 5],
    ["t12/d0/c11/d12/H5", "t12/d0/c11/d12", 5],
    ["t12/h5", "t12", 5],
  ])("reads %s as a device path and a param number", (target, path, index) => {
    expect(parseHostedTarget(target)).toStrictEqual({
      devicePath: path,
      index,
    });
  });

  it.each([
    ["something before the track", "xt0/d0/h5"],
    ["something after the number", "t0/d0/h5x"],
    ["a plain param name", "t0/d0/Cutoff"],
    ["a track with something after its number", "t0x/d0/h5"],
  ])("reads nothing from %s", (_label, target) => {
    expect(parseHostedTarget(target)).toBeNull();
  });
});

describe("resolveHostedTarget", () => {
  const TRACK = { kind: "regular", index: 12 } as const;

  beforeEach(() => {
    mockNonExistentObjects();
  });

  it("refuses param 0, which no plug-in has", () => {
    expect(() =>
      resolveHostedTarget({ devicePath: "t12/d10", index: 0 }, TRACK),
    ).toThrow("h0 is not a hosted plug-in's param id (they look like h56)");
  });

  it("takes param 1, the first, as far as looking for the device", () => {
    expect(() =>
      resolveHostedTarget({ devicePath: "t12/d10", index: 1 }, TRACK),
    ).toThrow('nothing at envelopes target "t12/d10"');
  });

  it("walks devices and chains of any index, up to finding no plug-in", () => {
    registerMockObject("dev", {
      type: "Device",
      path: livePath.track(12).device(10).chain(11).device(12),
    });

    expect(() =>
      resolveHostedTarget({ devicePath: "t12/d10/c11/d12", index: 5 }, TRACK),
    ).toThrow("t12/d10/c11/d12 is not a hosted plug-in");
  });
});
