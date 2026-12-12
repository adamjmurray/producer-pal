// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import { parseClipCall } from "#src/tools/clip/update/helpers/call/parse-clip-call.ts";
import { type ClipUpdateArgs } from "#src/tools/clip/update/helpers/call/clip-update-args.ts";

describe("parseClipCall - a list that doesn't match the clips named", () => {
  it.each([
    ["name", "A,B,C"],
    ["color", "#FF0000,#00FF00,#0000FF"],
    ["timeSignature", "4/4,3/4,5/4"],
    ["scale", "C Major,D Major,E Major"],
    ["start", "1|1,2|1,3|1"],
    ["length", "1bar,2bar,3bar"],
    ["firstStart", "1|1,2|1,3|1"],
    ["quantizePitch", "C3,D3,E3"],
    ["arrangementStart", "1|1,2|1,3|1"],
    ["arrangementLength", "1bar,2bar,3bar"],
    ["toPath", "t0/s0,t0/s1,t0/s2"],
    ["toSlot", "0/0,0/1,0/2"],
  ] as Array<[keyof ClipUpdateArgs, string]>)(
    "names %s in the refusal",
    (param, value) => {
      expect(() => parseClipCall({ id: "1,2", [param]: value })).toThrow(
        new RegExp(`^id names 2 entries but ${param} names 3 entries\\.`),
      );
    },
  );
});

describe("parseClipCall - what it reads from the call", () => {
  it("tells a call that names no clip how to name one", () => {
    expect(() => parseClipCall({ name: "A" })).toThrow(
      'id or path is required, e.g. path: "t0/s0"; ppal-read-track (include session-clips or arrangement-clips) lists them',
    );
  });

  it("reports a move named by toPath as toPath, and by toSlot as toSlot", () => {
    expect(parseClipCall({ id: "1", toPath: "t0/s1" }).destinationParam).toBe(
      "toPath",
    );
    expect(parseClipCall({ id: "1", toSlot: "0/1" }).destinationParam).toBe(
      "toSlot",
    );
  });

  it("names the start param a toPath position came from", () => {
    expect(parseClipCall({ id: "1", toPath: "t0[2|1]" }).startParam).toBe(
      "toPath",
    );
  });

  it("names toPath as the start param when only some clips got a position", () => {
    expect(parseClipCall({ id: "1,2", toPath: "t0[2|1],t1" }).startParam).toBe(
      "toPath",
    );
  });

  it("counts a path's entries without splitting inside its brackets", () => {
    expect(() => parseClipCall({ id: "1,2,3", toPath: "t0[loc:A,B]" })).toThrow(
      /^toPath names 1 destination but the call names 3 clips\./,
    );
  });

  it("names arrangementStart when no toPath position was sent", () => {
    registerMockObject("live-set", {
      path: "live_set",
      type: "Song",
      properties: { signature_numerator: 4, signature_denominator: 4 },
    });

    expect(
      parseClipCall({ id: "1", toPath: "t0", arrangementStart: "2|1" })
        .startParam,
    ).toBe("arrangementStart");
    expect(parseClipCall({ id: "1", name: "A" }).startParam).toBe(
      "arrangementStart",
    );
  });
});
