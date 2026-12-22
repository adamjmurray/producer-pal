// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  isSwitchedOff,
  refuseNoWrite,
} from "#src/tools/shared/validation/lists/refuse-no-write.ts";

const NOTHING = (objects: string): string =>
  `nothing to update: id and path only name the ${objects}; also send a param to change`;

describe("refuseNoWrite", () => {
  it.each(["id", "ids", "path", "paths"])(
    "refuses a call that only names its targets with %s",
    (param) => {
      expect(() => refuseNoWrite({ [param]: "1" }, "tracks")).toThrow(
        new Error(NOTHING("tracks")),
      );
    },
  );

  it("says only to send a param when the tool has no targets to name", () => {
    expect(() => refuseNoWrite({})).toThrow(
      new Error("nothing to update: send a param to change"),
    );
  });

  it("refuses a call whose only other param is force, which writes nothing alone", () => {
    expect(() => refuseNoWrite({ id: "1", force: true }, "clips")).toThrow(
      "nothing to update",
    );
  });

  it.each([
    "toPath",
    "copyParamsFrom",
    "toSlot",
    "arrangementStart",
    "arrangementLength",
    "arrangementSplit",
    "split",
  ])("reads a blank %s as unsent, and a filled one as a write", (param) => {
    expect(() => refuseNoWrite({ id: "1", [param]: "" }, "clips")).toThrow(
      "nothing to update",
    );
    expect(() =>
      refuseNoWrite({ id: "1", [param]: "t1" }, "clips"),
    ).not.toThrow();
  });

  it("takes a blank name, which clears it, as a write", () => {
    expect(() => refuseNoWrite({ id: "1", name: "" }, "clips")).not.toThrow();
  });

  it.each(["focus", "wrapInRack", "duplicateLoop"])(
    "reads %s sent off as nothing and sent on as a write",
    (param) => {
      expect(isSwitchedOff(param, false)).toBe(true);
      expect(isSwitchedOff(param, true)).toBe(false);
      expect(() => refuseNoWrite({ id: "1", [param]: false }, "clips")).toThrow(
        "nothing to update",
      );
      expect(() =>
        refuseNoWrite({ id: "1", [param]: true }, "clips"),
      ).not.toThrow();
    },
  );

  it("doesn't read any other param sent false as a switch", () => {
    expect(isSwitchedOff("mute", false)).toBe(false);
    expect(() =>
      refuseNoWrite({ id: "1", mute: false }, "tracks"),
    ).not.toThrow();
  });
});
