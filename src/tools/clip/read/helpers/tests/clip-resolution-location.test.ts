// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api-property-helpers.ts";
import {
  clearMockRegistry,
  mockNonExistentObjects,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  resolveClip,
  resolveClipLocation,
  resolveReturnClip,
} from "#src/tools/clip/read/helpers/clip-resolution.ts";

/**
 * Put a clip in a session slot.
 * @param id - The clip's id
 * @param track - Its track index
 * @param scene - Its scene index
 */
function clipAt(id: string, track: number, scene: number): void {
  registerMockObject(id, {
    path: livePath.track(track).clipSlot(scene).clip(),
    type: "Clip",
  });
}

describe("resolveClipLocation - an id beside a location", () => {
  beforeEach(() => {
    clearMockRegistry();
  });

  it("takes an id that names the clip at the location", () => {
    clipAt("c1", 0, 1);

    expect(resolveClipLocation({ id: "c1", path: "t0/s1" })).toStrictEqual({
      clipId: "c1",
      trackIndex: 0,
      sceneIndex: 1,
    });
  });

  it.each([
    ["a path", { path: "t0/s1" }, "path and id name different clips; use one"],
    ["a slot", { slot: "0/1" }, "slot and id name different clips; use one"],
    [
      "a trackIndex and sceneIndex",
      { trackIndex: 0, sceneIndex: 1 },
      "trackIndex/sceneIndex and id name different clips; use one",
    ],
  ])("refuses an id naming another clip than %s does", (_label, where, why) => {
    clipAt("c1", 0, 1);
    clipAt("c2", 2, 2);

    expect(() => resolveClipLocation({ id: "c2", ...where })).toThrow(why);
  });

  it("names the param the id came under", () => {
    clipAt("c1", 0, 1);
    clipAt("c2", 2, 2);

    expect(() =>
      resolveClipLocation({
        id: "c2",
        path: "t0/s1",
        targetNames: { idParam: "ids", pathParam: "paths" },
      }),
    ).toThrow("paths and ids name different clips; use one");
  });

  it("checks a trackIndex only against a sceneIndex beside it", () => {
    clipAt("c2", 2, 2);

    expect(
      resolveClipLocation({ id: "c2", trackIndex: 0, sceneIndex: null }),
    ).toStrictEqual({ clipId: "c2", trackIndex: 0, sceneIndex: null });
    expect(
      resolveClipLocation({ id: "c2", trackIndex: null, sceneIndex: 1 }),
    ).toStrictEqual({ clipId: "c2", trackIndex: null, sceneIndex: 1 });
  });

  it("lets a location with no id through unchecked", () => {
    mockNonExistentObjects();

    expect(resolveClipLocation({ path: "t0/s1" })).toStrictEqual({
      clipId: null,
      trackIndex: 0,
      sceneIndex: 1,
    });
    expect(resolveClipLocation({ slot: "0/1" })).toStrictEqual({
      clipId: null,
      trackIndex: 0,
      sceneIndex: 1,
    });
  });

  it("takes an id naming the clip an arrangement path names, and no other", () => {
    registerMockObject("live-set", {
      path: livePath.liveSet,
      properties: { signature_numerator: 4, signature_denominator: 4 },
    });
    registerMockObject("arr_clip", {
      path: livePath.track(1).arrangementClip(0),
      type: "Clip",
      properties: { start_time: 16, end_time: 20, is_arrangement_clip: 1 },
    });
    registerMockObject("track_1", {
      path: livePath.track(1),
      type: "Track",
      properties: { arrangement_clips: children("arr_clip") },
    });

    expect(
      resolveClipLocation({ id: "arr_clip", path: "t1[5|1]" }),
    ).toStrictEqual({ clipId: "arr_clip", trackIndex: null, sceneIndex: null });
    expect(() => resolveClipLocation({ id: "stale", path: "t1[5|1]" })).toThrow(
      'id "stale" and path "t1[5|1]" name different clips',
    );
  });

  it("refuses an id naming another clip than a return track's slot", () => {
    registerMockObject("live_app", {
      path: "live_app",
      methods: { get_version_string: () => "13.0.0" },
    });
    registerMockObject("r1", {
      path: livePath.returnTrack(0).clipSlot(1).clip(),
      type: "Clip",
    });
    clipAt("c2", 2, 2);

    expect(() => resolveClipLocation({ id: "c2", path: "rt0/s1" })).toThrow(
      "path and id name different clips; use one",
    );
    expect(resolveClipLocation({ id: "r1", path: "rt0/s1" })).toStrictEqual({
      clipId: "r1",
      trackIndex: null,
      sceneIndex: 1,
      returnIndex: 0,
    });
  });

  it("lets a return track's slot with no id through, without looking up an id", () => {
    registerMockObject("live_app", {
      path: "live_app",
      methods: { get_version_string: () => "13.0.0" },
    });

    expect(resolveClipLocation({ path: "rt0/s1" })).toStrictEqual({
      clipId: null,
      trackIndex: null,
      sceneIndex: 1,
      returnIndex: 0,
    });
  });

  it("names slot when the slot can't be read", () => {
    expect(() => resolveClipLocation({ slot: "x" })).toThrow(/invalid slot/);
  });

  it("names clipId when both spellings of the id were sent", () => {
    expect(() => resolveClipLocation({ id: "a", clipId: "b" })).toThrow(
      /clipId/,
    );
  });
});

describe("resolveClip and resolveReturnClip - a slot the caller has checked", () => {
  beforeEach(() => {
    mockNonExistentObjects();
  });

  it("calls an empty slot empty without checking its track and scene again", () => {
    expect(resolveClip(null, 5, 6, true)).toStrictEqual({
      found: false,
      emptySlotResponse: { id: null, type: null, name: null, path: "t5/s6" },
    });
    expect(resolveReturnClip(5, 6, true)).toStrictEqual({
      found: false,
      emptySlotResponse: { id: null, type: null, name: null, path: "rt5/s6" },
    });
  });

  it("checks the track and scene of an empty slot when nobody has", () => {
    expect(() => resolveClip(null, 5, 6)).toThrow('no track at "t5"');
    expect(() => resolveReturnClip(5, 6)).toThrow('no track at "rt5"');
  });
});
