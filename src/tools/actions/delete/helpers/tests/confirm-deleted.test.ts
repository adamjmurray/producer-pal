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
import { watchObject } from "../confirm-deleted.ts";

describe("watchObject", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("reads the holding list, never the dead id, once the object goes", () => {
    simulateMockDeletes();
    registerMockObject("live_set", {
      path: livePath.liveSet,
      properties: { tracks: children("track_0", "track_1") },
    });
    registerMockObject("track_0", { path: String(livePath.track(0)) });

    const track = registerMockObject("track_1", {
      path: String(livePath.track(1)),
    });
    const stillThere = watchObject(LiveAPI.from("track_1"), "track_1");

    expect(stillThere()).toBe(true);

    const from = LiveAPI.from.bind(LiveAPI);
    const deadLookups: string[] = [];

    vi.spyOn(LiveAPI, "from").mockImplementation((idOrPath) => {
      if (isMockObjectDeleted(String(idOrPath))) {
        deadLookups.push(String(idOrPath));
      }

      return from(idOrPath);
    });
    deleteMockObject(track.path);

    expect(stillThere()).toBe(false);
    expect(deadLookups).toStrictEqual([]);
  });

  it("falls back to looking the id up when no list holds it", () => {
    registerMockObject("loose", { path: "live_set master_track" });

    const stillThere = watchObject(LiveAPI.from("loose"), "loose");

    expect(stillThere()).toBe(true);

    deleteMockObject("loose");
    simulateMockDeletes();

    expect(stillThere()).toBe(false);
  });
});
