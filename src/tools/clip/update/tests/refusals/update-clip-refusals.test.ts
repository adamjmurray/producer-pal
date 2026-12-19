// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  laneWithPositionPerClip,
  refuseConvertWithMove,
  refuseConvertWithSplit,
  refuseRegionWithDuplicateLoop,
  refuseSplitWithMove,
  refuseUnreadableCall,
} from "#src/tools/clip/update/helpers/update-clip-refusals.ts";

describe("laneWithPositionPerClip", () => {
  it.each([
    ["a track and a position per clip", "t0", "1|1,2|1", true],
    ["a take lane and a position per clip", "t0/l1", "1|1,2|1", true],
    ["no toPath", undefined, "1|1,2|1", false],
    ["no arrangementStart", "t0", undefined, false],
    ["one position, which would stack the clips", "t0", "1|1", false],
    ["a slot, which holds one clip", "t0/s1", "1|1,2|1", false],
  ])("is %s", (_label, toPath, arrangementStart, expected) => {
    expect(laneWithPositionPerClip(toPath, arrangementStart)).toBe(expected);
  });

  it("names the param whose path can't be read", () => {
    expect(() => laneWithPositionPerClip("t0,,", "1|1,2|1")).toThrow(
      /invalid toPath/,
    );
    expect(() => laneWithPositionPerClip("t0", "1|1,,")).toThrow(
      /invalid arrangementStart/,
    );
  });
});

describe("refuseUnreadableCall - one destination for several clips", () => {
  it("accepts a call that names no destination", () => {
    expect(() => refuseUnreadableCall({}, 2)).not.toThrow();
  });

  it("accepts a blank destination", () => {
    expect(() => refuseUnreadableCall({ toPath: "" }, 2)).not.toThrow();
  });

  it("refuses one toPath lane for two clips, and says what a bare position does", () => {
    expect(() => refuseUnreadableCall({ toPath: "t0/s1" }, 2)).toThrow(
      "toPath names 1 destination but the call names 2 clips. A destination holds one object, so toPath must name one per clip, in order. A bare [5|1] keeps each clip on its own track.",
    );
  });

  it("refuses one toSlot for two clips, with no hint about bare positions", () => {
    expect(() => refuseUnreadableCall({ toSlot: "0/1" }, 2)).toThrow(
      new RegExp(
        "^toSlot names 1 destination but the call names 2 clips\\. A destination holds one object, so toSlot must name one per clip, in order\\.$",
      ),
    );
  });

  it("lets a bare position cover every clip", () => {
    expect(() => refuseUnreadableCall({ toPath: "[5|1]" }, 2)).not.toThrow();
  });

  it("lets one lane take a position per clip", () => {
    expect(() =>
      refuseUnreadableCall({ toPath: "t0", arrangementStart: "1|1,2|1" }, 2),
    ).not.toThrow();
  });

  it("accepts one clip sent to one slot", () => {
    expect(() => refuseUnreadableCall({ toSlot: "0/1" }, 1)).not.toThrow();
  });
});

describe("refuseRegionWithDuplicateLoop", () => {
  it("names the one param sent", () => {
    expect(() => refuseRegionWithDuplicateLoop("1|1", undefined, true)).toThrow(
      "duplicateLoop cannot be combined with start: start sets the loop region, which is exactly what duplicateLoop doubles. To double the whole clip, send duplicateLoop on its own. To double just part of it, send start in a separate call first.",
    );
  });

  it("names both params when both were sent", () => {
    expect(() => refuseRegionWithDuplicateLoop("1|1", "2bar", true)).toThrow(
      "duplicateLoop cannot be combined with start or length: start/length set the loop region, which is exactly what duplicateLoop doubles. To double the whole clip, send duplicateLoop on its own. To double just part of it, send start/length in a separate call first.",
    );
  });

  it("lets a plain duplicateLoop and a plain region through", () => {
    expect(() =>
      refuseRegionWithDuplicateLoop(undefined, undefined, true),
    ).not.toThrow();
    expect(() =>
      refuseRegionWithDuplicateLoop("1|1", "2bar", false),
    ).not.toThrow();
  });
});

describe("refuseSplitWithMove", () => {
  it("names every param the split conflicts with, and what to do instead", () => {
    expect(() =>
      refuseSplitWithMove({
        arrangementSplit: "2|1",
        toPath: "t0",
        arrangementStart: "1|1",
      }),
    ).toThrow(
      "arrangementSplit cannot be combined with toPath or arrangementStart: the split makes new clips, and toPath or arrangementStart pairs 1:1 with the clips this call names, while a single value covers every one of them. The new pieces either miss it or all take it, and neither is the call you wrote. Send arrangementSplit on its own, then toPath or arrangementStart in a second call, on the ids the split returns.",
    );
  });

  it.each([
    ["toSlot", { toSlot: "0/1" }],
    ["arrangementLength", { arrangementLength: "1bar" }],
  ])("refuses a split with %s", (param, extra) => {
    expect(() => refuseSplitWithMove({ split: "2|1", ...extra })).toThrow(
      `split cannot be combined with ${param}:`,
    );
  });

  it("lets a split with nothing else through", () => {
    expect(() =>
      refuseSplitWithMove({ arrangementSplit: "2|1" }),
    ).not.toThrow();
    expect(() =>
      refuseSplitWithMove({
        arrangementSplit: "2|1",
        toPath: " ",
        toSlot: ",",
      }),
    ).not.toThrow();
  });
});

describe("refuseConvertWithSplit", () => {
  it("says to send the split alone, then convert", () => {
    expect(() =>
      refuseConvertWithSplit("arrangement", "2|1", undefined),
    ).toThrow(
      "convert cannot be combined with arrangementSplit: the split makes several clips and the conversion would have to pick one. Send arrangementSplit on its own, then convert the piece you want in a second call.",
    );
  });

  it("lets a conversion or a split through alone", () => {
    expect(() =>
      refuseConvertWithSplit("arrangement", undefined, undefined),
    ).not.toThrow();
    expect(() =>
      refuseConvertWithSplit(undefined, "2|1", undefined),
    ).not.toThrow();
  });
});

describe("refuseConvertWithMove", () => {
  it("names every move param and says to send them alone", () => {
    expect(() =>
      refuseConvertWithMove({
        convert: "arrangement",
        toPath: "t0",
        toSlot: "0/1",
        arrangementStart: "1|1",
      }),
    ).toThrow(
      "convert cannot be combined with toPath or toSlot or arrangementStart: the move changes where the clip is, and the conversion adds a track that shifts later paths. Send toPath or toSlot or arrangementStart on its own, then convert in a second call.",
    );
  });

  it("lets a conversion through alone", () => {
    expect(() =>
      refuseConvertWithMove({ convert: "arrangement" }),
    ).not.toThrow();
    expect(() => refuseConvertWithMove({ toPath: "t0" })).not.toThrow();
  });
});

describe("refuseUnreadableCall - blank list entries", () => {
  it.each([
    ["timeSignature", "4/4,,3/4"],
    ["quantizePitch", "C3,,D3"],
    ["start", "1|1,,2|1"],
    ["firstStart", "1|1,,2|1"],
    ["length", "1,,2"],
  ])("names %s when it has an empty entry", (param, value) => {
    expect(() => refuseUnreadableCall({ [param]: value }, 3)).toThrow(
      `invalid ${param} "${value}" - it has an empty entry`,
    );
  });
});
