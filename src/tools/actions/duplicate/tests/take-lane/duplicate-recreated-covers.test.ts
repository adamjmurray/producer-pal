// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A re-created copy asked for less than its source is cut to that length first,
// so it covers and clears only that. Copies shorter than their source don't
// claim to cut each other.

import { describe, expect, it, vi } from "vitest";
import "../duplicate-mocks-test-helpers.ts";
import { registerTakeLaneTrack } from "#src/tools/shared/arrangement/tests/helpers/take-lane-test-helpers.ts";

vi.mock(import("#src/shared/max/v8-max-console.ts"), () => ({
  maxError: vi.fn(),
  maxLog: vi.fn(),
  emitWarning: vi.fn(),
}));

import { duplicate } from "#src/tools/actions/duplicate/duplicate.ts";
import { cutCopiesInHolding } from "./duplicate-cut-short-test-helpers.ts";
import {
  registerArrangementSource,
  registerLiveSet,
  registerTakeLaneSource,
} from "#src/tools/actions/duplicate/helpers/duplicate-take-lane-test-helpers.ts";

type Entry = { path: string; detail?: string };

// An 8-bar source: 32 beats, so its own footprint reaches 4 bars past a copy.
const EIGHT_BARS = {
  length: 32,
  end_time: 32,
  loop_end: 32,
  end_marker: 32,
  looping: 0,
};

/**
 * @param toPath - The destinations
 * @param arrangementLength - One length per destination
 * @returns The entries
 */
async function copyAll(
  toPath: string,
  arrangementLength: string,
  id = "src_clip",
): Promise<Entry[]> {
  return (await duplicate({
    type: "clip",
    id,
    toPath,
    arrangementLength,
  })) as Entry[];
}

describe("copies shorter than the clip they re-create", () => {
  it("doesn't say a promoted copy was shortened by one past its end", async () => {
    registerLiveSet();
    cutCopiesInHolding(registerTakeLaneTrack({ initialLanes: 1 }));
    registerTakeLaneSource(EIGHT_BARS);

    const entries = await copyAll(
      "t0[9|1],t0[13|1]",
      "2bar,2bar",
      "tl_src_clip",
    );

    // 9|1 ends at 11|1; the 8-bar source's span would have reached 13|1.
    expect(entries.map((entry) => entry.detail ?? "")).toStrictEqual([
      expect.not.stringContaining("shortened"),
      expect.not.stringContaining("shortened"),
    ]);
  });

  it("doesn't say a lane copy was shortened by one past its end", async () => {
    registerLiveSet();
    cutCopiesInHolding(registerTakeLaneTrack({ initialLanes: 0 }));
    registerArrangementSource(true, undefined, { extraProps: EIGHT_BARS });

    const entries = await copyAll("t0/l0[9|1],t0/l0[13|1]", "2bar,2bar");

    expect(entries.map((entry) => entry.detail ?? "")).toStrictEqual([
      expect.not.stringContaining("shortened"),
      expect.not.stringContaining("shortened"),
    ]);
  });

  it("doesn't say a copy was cut by one that lands past its own end", async () => {
    registerLiveSet();
    cutCopiesInHolding(registerTakeLaneTrack({ initialLanes: 1 }));
    registerTakeLaneSource(EIGHT_BARS);

    // 11|1 is a bar long, inside the 8-bar span 9|1's source would have had.
    const entries = await copyAll(
      "t0[11|1],t0[9|1]",
      "1bar,2bar",
      "tl_src_clip",
    );

    expect(entries.map((entry) => entry.detail ?? "")).toStrictEqual([
      expect.not.stringMatching(/shortened|overwritten/),
      expect.not.stringMatching(/shortened|overwritten/),
    ]);
  });

  it("still says a copy a later one really cuts into was shortened", async () => {
    registerLiveSet();
    cutCopiesInHolding(registerTakeLaneTrack({ initialLanes: 1 }));
    registerTakeLaneSource(EIGHT_BARS);

    // 9|1 is 4 bars long, and 11|1 lands on its back half.
    const entries = await copyAll(
      "t0[9|1],t0[11|1]",
      "4bar,1bar",
      "tl_src_clip",
    );

    expect(entries[0]?.detail).toContain("shortened by t0[11|1] later");
  });

  it("still says a lane copy a later one really cuts into was shortened", async () => {
    registerLiveSet();
    cutCopiesInHolding(registerTakeLaneTrack({ initialLanes: 0 }));
    registerArrangementSource(true, undefined, { extraProps: EIGHT_BARS });

    const entries = await copyAll("t0/l0[9|1],t0/l0[11|1]", "4bar,1bar");

    expect(entries[0]?.detail).toContain("shortened by t0/l0[11|1] later");
  });
});
