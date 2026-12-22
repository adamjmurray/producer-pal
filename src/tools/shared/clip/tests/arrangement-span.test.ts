// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import {
  arrangementSpan,
  isSpanLoss,
  keptSpan,
  noteSpanLoss,
} from "../arrangement-span.ts";

const PATH = livePath.track(0).arrangementClip(0);
const METER = { numerator: 4, denominator: 4 };

/**
 * Register a clip with the given properties and build it.
 * @param properties - The clip's mocked properties
 * @returns The clip
 */
function clipWith(properties: Record<string, unknown>): LiveAPI {
  registerMockObject("clip", { path: PATH, type: "Clip", properties });

  return LiveAPI.from(PATH);
}

/**
 * A clip whose timeline edges are as given.
 * @param start - start_time
 * @param end - end_time
 * @returns The clip
 */
function clipSpanning(start: number, end: number): LiveAPI {
  return clipWith({
    is_arrangement_clip: 1,
    start_time: start,
    end_time: end,
  });
}

describe("arrangementSpan", () => {
  it("is end minus start for an arrangement clip", () => {
    expect(arrangementSpan(clipSpanning(16, 32))).toBe(16);
  });

  it("is null for a session clip", () => {
    expect(
      arrangementSpan(
        clipWith({ is_arrangement_clip: 0, start_time: 0, end_time: 8 }),
      ),
    ).toBeNull();
  });

  it.each([
    ["empty", 8, 8],
    ["backwards", 8, 4],
    ["unbounded", 0, Infinity],
  ])("is null for a clip whose span is %s", (_kind, start, end) => {
    expect(arrangementSpan(clipSpanning(start, end))).toBeNull();
  });

  it("is null when the edges can't be read", () => {
    expect(arrangementSpan(clipWith({ is_arrangement_clip: 1 }))).toBeNull();
  });
});

describe("noteSpanLoss", () => {
  it("says nothing when the source had no span to keep", () => {
    const losses: string[] = [];

    noteSpanLoss(clipSpanning(0, 8), null, METER, "why", losses);

    expect(losses).toStrictEqual([]);
  });

  it("says nothing when the copy's edges can't be read", () => {
    const losses: string[] = [];

    noteSpanLoss(clipWith({}), 16, METER, "why", losses);

    expect(losses).toStrictEqual([]);
  });

  it("says nothing when the copy kept the span", () => {
    const losses: string[] = [];

    noteSpanLoss(clipSpanning(40, 56), 16, METER, "why", losses);

    expect(losses).toStrictEqual([]);
  });

  it("names both lengths in bars, and the cause, when the span changed", () => {
    const losses: string[] = [];

    noteSpanLoss(clipSpanning(40, 52), 16, METER, "Live said so", losses);

    expect(losses).toStrictEqual(["length is 3bar, not 4bar: Live said so"]);
    expect(isSpanLoss(losses[0] as string)).toBe(true);
  });

  it("doesn't blame a shortening when the copy came out longer", () => {
    const losses: string[] = [];

    noteSpanLoss(clipSpanning(40, 64), 16, METER, "Live said so", losses);

    expect(losses).toStrictEqual([
      "length is 6bar, not 4bar: Live made the new clip longer",
    ]);
  });
});

describe("keptSpan", () => {
  it("is true when the copy reads back at the source's span", () => {
    expect(keptSpan(clipSpanning(40, 56), 16)).toBe(true);
  });

  it("is false when the span differs", () => {
    expect(keptSpan(clipSpanning(40, 52), 16)).toBe(false);
  });

  it("is false when the source had no span", () => {
    expect(keptSpan(clipSpanning(40, 56), null)).toBe(false);
  });

  it("is false when the source had no span, even for an empty copy", () => {
    expect(keptSpan(clipSpanning(40, 40), null)).toBe(false);
  });

  it("is false when the copy can't be read", () => {
    expect(keptSpan(clipWith({}), 16)).toBe(false);
  });
});

describe("isSpanLoss", () => {
  it("is false for any other loss", () => {
    expect(isSpanLoss("groove isn't copied")).toBe(false);
  });
});
