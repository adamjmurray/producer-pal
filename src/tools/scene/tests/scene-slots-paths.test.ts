// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import "#src/live-api-adapter/live-api-extensions.ts";
import { MAX_AUTO_CREATED_SCENES } from "#src/tools/constants.ts";
import { registerTwoSceneSet } from "./scene-fixtures.ts";
import {
  resolveCreateSceneIndex,
  resolveCreateSceneSpots,
  validateSceneIndexCap,
} from "../helpers/scene-slots.ts";

/**
 * @param run - Something that is refused
 * @returns The message it is refused with
 */
function refusal(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    return (error as Error).message;
  }

  throw new Error("expected a refusal");
}

describe("scene paths", () => {
  beforeEach(() => {
    registerTwoSceneSet();
  });

  describe("resolveCreateSceneSpots", () => {
    it("spells a deprecated index as the path it stands for, once per count", () => {
      expect(resolveCreateSceneSpots(undefined, 3, 2)).toStrictEqual([
        { spot: 3, spelled: "s3" },
        { spot: 3, spelled: "s3" },
      ]);
    });

    it("keeps each path as the caller wrote it", () => {
      expect(
        resolveCreateSceneSpots("s+, s1", undefined, undefined),
      ).toStrictEqual([
        { spot: "end", spelled: "s+" },
        { spot: 1, spelled: "s1" },
      ]);
    });

    it("refuses a count below 1 on the deprecated index", () => {
      expect(refusal(() => resolveCreateSceneSpots(undefined, 1, 0))).toBe(
        "count must be at least 1",
      );
    });

    it("refuses a count below 1 on a path", () => {
      expect(refusal(() => resolveCreateSceneSpots("s1", undefined, 0))).toBe(
        "count must be at least 1",
      );
    });

    it("needs a path or an index", () => {
      expect(
        refusal(() => resolveCreateSceneSpots(undefined, undefined, 1)),
      ).toBe("path is required");
    });

    it("names the param a hole in the path list is in", () => {
      expect(
        refusal(() => resolveCreateSceneSpots("s1,,s2", undefined, undefined)),
      ).toMatch(/^invalid path "s1,,s2" - it has an empty entry/);
    });

    it("names the param a path it can't read is in", () => {
      expect(
        refusal(() =>
          resolveCreateSceneSpots("nonsense", undefined, undefined),
        ),
      ).toMatch(/^invalid path "nonsense"/);
    });

    it("names the param a path that is no place for a scene is in", () => {
      expect(
        refusal(() => resolveCreateSceneSpots("t0", undefined, undefined)),
      ).toBe(
        'invalid path "t0" - it names no place for a scene; expected "s+" or "s<index>"',
      );
    });
  });

  describe("resolveCreateSceneIndex", () => {
    it("names the param a hole in the path list is in", () => {
      expect(
        refusal(() =>
          resolveCreateSceneIndex(
            "s1,,s2",
            undefined,
            LiveAPI.from("live_set"),
          ),
        ),
      ).toMatch(/^invalid path "s1,,s2" - it has an empty entry/);
    });

    it("refuses a list, since a capture makes one scene", () => {
      expect(
        refusal(() =>
          resolveCreateSceneIndex("s1,s2", undefined, LiveAPI.from("live_set")),
        ),
      ).toBe("capture makes one scene, but path names 2 places - send one");
    });
  });

  describe("validateSceneIndexCap", () => {
    it("says how many scenes it refused, and where the first would land", () => {
      expect(
        refusal(() =>
          validateSceneIndexCap([
            MAX_AUTO_CREATED_SCENES,
            MAX_AUTO_CREATED_SCENES + 1,
          ]),
        ),
      ).toBe(
        `creating 2 scenes at index ${MAX_AUTO_CREATED_SCENES} would exceed the maximum allowed scenes (${MAX_AUTO_CREATED_SCENES})`,
      );
    });

    it("allows the last scene the cap holds", () => {
      expect(() =>
        validateSceneIndexCap([MAX_AUTO_CREATED_SCENES - 1]),
      ).not.toThrow();
    });
  });
});
