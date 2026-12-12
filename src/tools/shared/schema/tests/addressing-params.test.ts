// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { getHiddenParam } from "../../tool-framework/hidden-param.ts";
import { addressingAliases, clipSlotAliases } from "../addressing-params.ts";

describe("addressingAliases", () => {
  it("folds ids onto id and paths onto path", () => {
    const params = addressingAliases();

    expect(Object.keys(params)).toStrictEqual(["ids", "paths"]);
    expect(getHiddenParam(params.ids!)).toStrictEqual({
      kind: "alias",
      canonical: "id",
    });
    expect(getHiddenParam(params.paths!)).toStrictEqual({
      kind: "alias",
      canonical: "path",
    });
  });

  it("adds a type-named id alias between them", () => {
    const params = addressingAliases({ idAlias: "clipId" });

    expect(Object.keys(params)).toStrictEqual(["ids", "clipId", "paths"]);
    expect(getHiddenParam(params.clipId!)).toStrictEqual({
      kind: "alias",
      canonical: "id",
    });
  });

  it("coerces a number the way the id params do", () => {
    expect(addressingAliases().ids!.parse(7)).toBe("7");
  });
});

describe("clipSlotAliases", () => {
  it("folds a track and scene index onto path, with an example", () => {
    const params = clipSlotAliases("t0/s0");

    expect(Object.keys(params)).toStrictEqual([
      "slot",
      "trackIndex",
      "sceneIndex",
    ]);
    expect(getHiddenParam(params.slot!)).toStrictEqual({
      kind: "deprecated",
      replacedBy: "path",
    });

    for (const name of ["trackIndex", "sceneIndex"]) {
      expect(getHiddenParam(params[name]!)).toStrictEqual({
        kind: "alias",
        canonical: "path",
        example: "t0/s0",
      });
    }
  });

  it.each(["trackIndex", "sceneIndex"])(
    "takes %s as a whole number from 0 up",
    (name) => {
      const param = clipSlotAliases("t0/s0")[name]!;

      expect(param.parse("0")).toBe(0);
      expect(param.parse(3)).toBe(3);
      expect(() => param.parse(-1)).toThrow(/expected number to be >=0/);
      expect(() => param.parse(1.5)).toThrow(/expected int/);
    },
  );
});
