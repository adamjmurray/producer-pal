// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from "vitest";
import "#src/live-api-adapter/live-api-extensions.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  deleteMockObject,
  isMockObjectDeleted,
  registerMockObject,
  simulateMockDeletes,
} from "#src/test/mocks/mock-registry.ts";
import { removeSpareCopy } from "../spare-copy.ts";

/**
 * A track holding one spare clip.
 * @param refuse - Whether Live ignores the delete
 * @returns The track
 */
function setUpSpare(refuse: boolean): LiveAPI {
  simulateMockDeletes();
  registerMockObject("track_0", {
    path: String(livePath.track(0)),
    type: "Track",
    properties: { arrangement_clips: children("spare_0") },
    methods: refuse ? { delete_clip: () => null } : {},
  });
  registerMockObject("spare_0", {
    path: livePath.track(0).arrangementClip(0),
    type: "Clip",
  });

  return LiveAPI.from(livePath.track(0));
}

describe("removeSpareCopy", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("says the spare is gone without looking up its dead id", () => {
    const track = setUpSpare(false);
    const from = LiveAPI.from.bind(LiveAPI);
    const deadLookups: string[] = [];

    vi.spyOn(LiveAPI, "from").mockImplementation((idOrPath) => {
      if (isMockObjectDeleted(String(idOrPath).replace(/^id /, ""))) {
        deadLookups.push(String(idOrPath));
      }

      return from(idOrPath);
    });

    expect(removeSpareCopy(track, "spare_0")).toBe(true);
    expect(deadLookups).toStrictEqual([]);
  });

  it("says the spare is still there when Live ignored the delete", () => {
    expect(removeSpareCopy(setUpSpare(true), "spare_0")).toBe(false);
  });

  it("looks the id up once when the spare was already gone", () => {
    const track = setUpSpare(false);
    const from = LiveAPI.from.bind(LiveAPI);
    const lookups: string[] = [];

    deleteMockObject("spare_0");
    vi.spyOn(LiveAPI, "from").mockImplementation((idOrPath) => {
      if (String(idOrPath).replace(/^id /, "") === "spare_0") {
        lookups.push(String(idOrPath));
      }

      return from(idOrPath);
    });

    expect(removeSpareCopy(track, "spare_0")).toBe(true);
    expect(lookups).toHaveLength(1);
  });
});
