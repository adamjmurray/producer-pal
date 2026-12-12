// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude Code (Anthropic), Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import {
  clearMockRegistry,
  mockNonExistentObjects,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  findTargetObject,
  namedTargets,
  spelledAs,
  targetObject,
  unreachedDetail,
} from "#src/tools/shared/validation/lists/named-targets.ts";
import "#src/live-api-adapter/live-api-extensions.ts";

describe("unreachedDetail", () => {
  it("says the request ran out of time", () => {
    expect(unreachedDetail("clip")).toBe(
      "the request ran out of time; re-run for this clip",
    );
  });

  it("leads with what wasn't done when given", () => {
    expect(unreachedDetail("clip", "not created")).toBe(
      "not created: the request ran out of time; re-run for this clip",
    );
  });
});

describe("spelledAs", () => {
  it("spells an id target as an id and anything else in quotes", () => {
    expect(spelledAs({ param: "id", value: "12" })).toBe("id 12");
    expect(spelledAs({ param: "path", value: "t0" })).toBe('"t0"');
  });
});

describe("namedTargets", () => {
  it("lists ids then paths, each under its own param", () => {
    expect(namedTargets({ id: "1, 2", path: "t0" })).toStrictEqual([
      { param: "id", value: "1" },
      { param: "id", value: "2" },
      { param: "path", value: "t0" },
    ]);
  });

  it("remembers the param a target was sent under when it was an alias", () => {
    expect(
      namedTargets({
        id: "1",
        path: "t0",
        idParam: "trackId",
        pathParam: "trackPath",
      }),
    ).toStrictEqual([
      { param: "id", value: "1", sent: "trackId" },
      { param: "path", value: "t0", sent: "trackPath" },
    ]);
  });
});

describe("finding what a target names", () => {
  beforeEach(() => {
    clearMockRegistry();
    registerMockObject("7", { path: "live_set scenes 0", type: "Scene" });
    registerMockObject("8", { path: "live_set tracks 0", type: "Track" });
  });

  const atPath = (): { id: string } => ({ id: "7" });

  it("hands back the object an id or a path names", () => {
    expect(
      findTargetObject({ param: "id", value: "8" }, "track", atPath),
    ).toStrictEqual({ object: expect.objectContaining({ id: "8" }) });
    expect(
      findTargetObject({ param: "path", value: "t0" }, "scene", atPath),
    ).toStrictEqual({ object: expect.objectContaining({ id: "7" }) });
  });

  it("skips a path that names the wrong kind of object, remembering what it named", () => {
    const found = findTargetObject(
      { param: "path", value: "t0" },
      "track",
      atPath,
    );

    expect(found).toStrictEqual({
      skip: expect.stringContaining("is not a track"),
      atStart: "7",
    });
    expect((found as { skip: string }).skip).not.toContain("path");
  });

  it("skips an id of the wrong kind of object, saying nothing of where it started", () => {
    const found = findTargetObject(
      { param: "id", value: "7", sent: "trackId" },
      "track",
      atPath,
    );

    expect(found).toStrictEqual({
      skip: expect.stringContaining("is not a track"),
      atStart: undefined,
    });
  });

  it("words a path that resolves to an id nothing holds as an id that doesn't exist", () => {
    mockNonExistentObjects();

    const gone = (): { id: string } => ({ id: "9" });
    const target = { param: "path", value: "t0" } as const;

    expect(findTargetObject(target, "track", gone)).toStrictEqual({
      skip: 'id "9" does not exist',
      atStart: "9",
    });
    expect(() => targetObject(target, "track", gone)).toThrow(
      new Error('id "9" does not exist'),
    );
  });

  it("names the param an id target was sent under when its object doesn't exist", () => {
    mockNonExistentObjects();

    const target = { param: "id", value: "9", sent: "trackId" } as const;

    expect(findTargetObject(target, "track", atPath)).toStrictEqual({
      skip: 'trackId "9" does not exist',
      atStart: undefined,
    });
    expect(() => targetObject(target, "track", atPath)).toThrow(
      new Error('trackId "9" does not exist'),
    );
  });

  it("refuses a path that names the wrong kind of object without naming the param", () => {
    expect(() =>
      targetObject({ param: "path", value: "t0" }, "track", atPath),
    ).toThrow(/^scene 0 \(id 7\) is not a track|is not a track/);
    expect(() =>
      targetObject({ param: "id", value: "7" }, "track", atPath),
    ).toThrow("is not a track");
  });
});
