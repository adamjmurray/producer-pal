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
  parseNameTarget,
  resolveNameTarget,
} from "#src/tools/clip/envelopes/targets/envelope-name-target.ts";

describe("parseNameTarget", () => {
  it.each([
    ["t12/d10/Freq", "t12/d10", "Freq"],
    ["rt12/d1/Freq", "rt12/d1", "Freq"],
    ["t0/d12/c13/d14/Dry/Wet", "t0/d12/c13/d14", "Dry/Wet"],
    ["t0/d0/ Freq ", "t0/d0", "Freq"],
    ["t0/d0/Gain/volumes", "t0/d0", "Gain/volumes"],
    ["t0/d0/Gain/send1x", "t0/d0", "Gain/send1x"],
    ["t0/d0/Gain/volume/x", "t0/d0", "Gain/volume/x"],
  ])("reads %s as a device path and a param name", (target, path, name) => {
    expect(parseNameTarget(target)).toStrictEqual({
      devicePath: path,
      name,
    });
  });

  it.each([
    ["a track segment with something before it", "xt0/d0/Freq"],
    ["a track segment with something after it", "t0x/d0/Freq"],
    ["a segment that only starts like a device", "t0/xd0/Freq"],
    ["a walk segment with something before it", "t0/xc0/d0/Freq"],
    ["a device segment with something after it", "t0/d0x/Freq"],
    ["a path with no track", "x/d0/Freq"],
    ["a track with no device", "t0/Freq"],
    ["a path that ends on a chain", "t0/d0/c1/Freq"],
    ["a name that is blank", "t0/d0/ "],
    ["a chain's volume", "t0/d0/Gain/volume"],
    ["a chain's pan", "t0/d0/Gain/pan"],
    ["a chain's send", "t0/d0/Gain/send12"],
  ])("reads nothing from %s", (_label, target) => {
    expect(parseNameTarget(target)).toBeNull();
  });
});

describe("resolveNameTarget", () => {
  const TRACK = { kind: "regular", index: 12 } as const;

  beforeEach(() => {
    mockNonExistentObjects();
  });

  it("says where nothing is, naming the param the path came from", () => {
    expect(() =>
      resolveNameTarget({ devicePath: "t12/d10", name: "Freq" }, TRACK),
    ).toThrow('nothing at envelopes target "t12/d10"');
  });

  it("refuses a device on another track, naming the clip's track", () => {
    registerMockObject("dev", {
      type: "Device",
      path: livePath.track(3).device(10),
    });

    expect(() =>
      resolveNameTarget({ devicePath: "t3/d10", name: "Freq" }, TRACK),
    ).toThrow(
      "t3/d10 is not on the clip's track (t12), and a clip can only automate its own track",
    );
  });

  it("refuses a path that can't be walked, naming the param the path came from", () => {
    expect(() =>
      resolveNameTarget({ devicePath: "t12/c0/d0", name: "Freq" }, TRACK),
    ).toThrow(
      'invalid envelopes target "t12/c0/d0" - "c0" can\'t follow a track',
    );
  });
});
