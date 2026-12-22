// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  clearMockRegistry,
  mockNonExistentObjects,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  alsoDoneInsideDetail,
  onlyMemberOf,
  tracksInside,
} from "../tracks-inside-group.ts";
import "#src/live-api-adapter/live-api-extensions.ts";

/**
 * Lay out regular tracks in order, each given the id of the group it sits in
 * (or none), as Live lists a group's tracks right after it.
 * @param groups - Each track's own id and its group's id, in track order
 */
function registerTracks(groups: Array<[string, string | null]>): void {
  for (const [index, [id, group]] of groups.entries()) {
    registerMockObject(id, {
      path: livePath.track(index),
      type: "Track",
      properties: {
        is_foldable: 0,
        ...(group == null ? {} : { group_track: ["id", Number(group)] }),
      },
    });
  }
}

/**
 * @param spy - A spy on LiveAPI.from
 * @returns The track paths it was asked for
 */
function trackLookups(spy: { mock: { calls: unknown[][] } }): string[] {
  return spy.mock.calls
    .map(([id]) => String(id))
    .filter((id) => /^live_set tracks \d+$/.test(id));
}

describe("tracksInside", () => {
  beforeEach(() => {
    clearMockRegistry();
    mockNonExistentObjects();
  });

  it("lists every track inside a group, nested groups included, and stops after them", () => {
    // 10 holds 11 and the group 12, which holds 13; 14 is outside.
    registerTracks([
      ["10", null],
      ["11", "10"],
      ["12", "10"],
      ["13", "12"],
      ["14", null],
    ]);

    expect(
      tracksInside(LiveAPI.from(livePath.track(0))).map(({ id }) => id),
    ).toStrictEqual(["11", "12", "13"]);
    expect(
      tracksInside(LiveAPI.from(livePath.track(2))).map(({ id }) => id),
    ).toStrictEqual(["13"]);
  });

  it("looks at no track for an object that isn't a regular track", () => {
    registerTracks([
      ["10", null],
      ["11", "10"],
    ]);
    registerMockObject("ret", { path: livePath.returnTrack(0) });

    const lookup = vi.spyOn(LiveAPI, "from");

    expect(tracksInside(LiveAPI.from("id ret"))).toStrictEqual([]);
    expect(trackLookups(lookup)).toStrictEqual([]);
  });
});

describe("onlyMemberOf", () => {
  beforeEach(() => {
    clearMockRegistry();
    mockNonExistentObjects();
  });

  it("names the group when the track is its only direct member", () => {
    registerTracks([
      ["10", null],
      ["11", "10"],
      ["12", null],
    ]);

    expect(onlyMemberOf(LiveAPI.from(livePath.track(1)))?.id).toBe("10");
  });

  it("counts only direct members, not what a nested group holds", () => {
    registerTracks([
      ["10", null],
      ["11", "10"],
      ["12", "11"],
    ]);

    expect(onlyMemberOf(LiveAPI.from(livePath.track(1)))?.id).toBe("10");
  });

  it("answers null for a track with a sibling, and for one in no group", () => {
    registerTracks([
      ["10", null],
      ["11", "10"],
      ["12", "10"],
      ["13", null],
    ]);

    expect(onlyMemberOf(LiveAPI.from(livePath.track(1)))).toBeNull();
    expect(onlyMemberOf(LiveAPI.from(livePath.track(3)))).toBeNull();
  });

  it("stops reading tracks once it has found a second member", () => {
    registerTracks([
      ["10", null],
      ["11", "10"],
      ["12", "10"],
      ["13", "10"],
      ["14", "10"],
      ["15", null],
    ]);

    const group = LiveAPI.from(livePath.track(1));
    const lookup = vi.spyOn(LiveAPI, "from");

    expect(onlyMemberOf(group)).toBeNull();
    expect(trackLookups(lookup)).toStrictEqual([
      String(livePath.track(1)),
      String(livePath.track(2)),
    ]);
  });
});

describe("alsoDoneInsideDetail", () => {
  it("says nothing when no track was inside", () => {
    expect(alsoDoneInsideDetail("copied", [])).toBeUndefined();
  });

  it("names one track, or counts several", () => {
    expect(alsoDoneInsideDetail("deleted", ["t1 (id 11)"])).toBe(
      "also deleted the track inside this group track: t1 (id 11)",
    );
    expect(alsoDoneInsideDetail("copied", ["t1 (id 11)", "t2 (id 12)"])).toBe(
      "also copied the 2 tracks inside this group track: t1 (id 11), t2 (id 12)",
    );
  });
});
