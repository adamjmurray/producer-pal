// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { parseEnvelopeLines } from "#src/tools/clip/envelopes/envelope-lines.ts";

describe("parseEnvelopeLines - which targets a line may name", () => {
  it.each([
    "volume",
    "pan",
    "send0",
    "send12",
    "472",
    "t12/d10/c11/volume",
    "t0/d0/h5",
    "t0/d0/Filter Freq",
  ])("takes %s", (target) => {
    expect(parseEnvelopeLines(`${target}: 1|1 0`)).toStrictEqual([
      { target, notation: "1|1 0" },
    ]);
  });

  it.each([
    "xvolume",
    "volumex",
    "send1x",
    "12x",
    "x12",
    "sendx",
    "Filter Freq",
  ])("refuses %s, which names no parameter", (target) => {
    expect(() => parseEnvelopeLines(`${target}: 1|1 0`)).toThrow(
      `Invalid envelopes target "${target}"`,
    );
  });
});

describe("parseEnvelopeLines - the colon that splits a line", () => {
  it("drops the spaces around the target", () => {
    expect(parseEnvelopeLines("volume : 1|1 0")).toStrictEqual([
      { target: "volume", notation: "1|1 0" },
    ]);
  });

  it("calls a line that starts with its colon a line with no target", () => {
    expect(() => parseEnvelopeLines(": 1|1 0")).toThrow(
      'Invalid envelopes target "" in ": 1|1 0"',
    );
  });

  it("says a line with no colon is not one", () => {
    expect(() => parseEnvelopeLines("volume 1|1 0")).toThrow(
      'Invalid envelopes line "volume 1|1 0": expected "<target>: <notation>"',
    );
  });

  it("keeps the notation's own error as the cause", () => {
    expect.assertions(2);

    try {
      parseEnvelopeLines("volume: 1|1 loud");
    } catch (error) {
      expect((error as Error).message).toContain(
        'Invalid envelopes line "volume: 1|1 loud"',
      );
      expect((error as Error).cause).toBeInstanceOf(Error);
    }
  });
});
