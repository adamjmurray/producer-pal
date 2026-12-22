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
import { clipIdAtPath } from "../clip-path-lookup.ts";
import "#src/live-api-adapter/live-api-extensions.ts";

describe("clipIdAtPath", () => {
  beforeEach(() => {
    mockNonExistentObjects();
  });

  it("names the clip a slot holds, without reading its track", () => {
    registerMockObject("clip-1", {
      path: livePath.track(0).clipSlot(2).clip(),
    });
    registerMockObject("track-0", { path: livePath.track(0) });

    expect(clipIdAtPath("t0/s2")).toStrictEqual({ id: "clip-1" });
  });

  it("names the path param in the reason when none is given", () => {
    registerMockObject("track-0", {
      path: livePath.track(0),
      properties: { is_foldable: 0 },
    });

    expect(clipIdAtPath("t0/s2")).toStrictEqual({
      id: null,
      reason: 'no clip at path "t0/s2"',
      empty: true,
    });
  });

  it("names the param the path came from", () => {
    registerMockObject("track-0", {
      path: livePath.track(0),
      properties: { is_foldable: 0 },
    });

    expect(clipIdAtPath("t0/s2", "toPath")).toStrictEqual({
      id: null,
      reason: 'no clip at toPath "t0/s2"',
      empty: true,
    });
  });

  it("says a group track's empty slot is empty for good", () => {
    registerMockObject("track-0", {
      path: livePath.track(0),
      properties: { is_foldable: 1 },
    });

    const lookup = clipIdAtPath("t0/s2");

    expect(lookup.id).toBeNull();
    expect(lookup.reason).toContain("is a group track; it holds no clips");
    expect(lookup.empty).toBe(true);
  });

  it("doesn't look for a group track when an arrangement position is empty", () => {
    registerMockObject("live-set", {
      path: livePath.liveSet,
      properties: { signature_numerator: 4, signature_denominator: 4 },
    });
    registerMockObject("track-0", {
      path: livePath.track(0),
      properties: { is_foldable: 0, arrangement_clips: [] },
    });
    const lookup = clipIdAtPath("t0[1|1]");

    expect(lookup).toStrictEqual({
      id: null,
      reason: 'no clip at path "t0[1|1]"',
      empty: true,
    });
  });
});
