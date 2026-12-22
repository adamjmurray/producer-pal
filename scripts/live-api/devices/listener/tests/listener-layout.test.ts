// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { code } from "./listener-rig-test-helpers.ts";

// listener.genexpr and listener.js share the stats buffer's layout by hand:
// this holds the two in step.
const genexpr = readFileSync(
  join(
    import.meta.dirname,
    "../../../../../max-for-live-device/listener/listener.genexpr",
  ),
  "utf8",
);

function constant(name: string): number {
  const match = new RegExp(`^const ${name} = (\\d+);`, "m").exec(code);

  if (match == null) {
    throw new Error(`listener.js has no const ${name}`);
  }

  return Number(match[1]);
}

// Every `poke(stats, <value>, <index>)` with a literal index: index -> value.
function pokes(): Map<number, string> {
  const out = new Map<number, string>();

  for (const [, value, index] of genexpr.matchAll(
    /poke\(stats,\s*([^,()]+),\s*(\d+)\)/g,
  )) {
    expect(out.has(Number(index))).toBe(false);
    out.set(Number(index), value!.trim());
  }

  return out;
}

describe("listener.genexpr and listener.js stats layout", () => {
  const stats = constant("STATS");
  const written = pokes();

  it("writes every slot below STATS once, and none past it", () => {
    expect([...written.keys()].toSorted((a, b) => a - b)).toStrictEqual(
      Array.from({ length: stats }, (_, i) => i),
    );
  });

  it("writes the slots listener.js reads by name where it expects them", () => {
    expect(written.get(constant("PEAK"))).toBe("pk");
    expect(written.get(constant("SAMPLE_RATE"))).toBe("samplerate");
    expect(written.get(constant("SLICE_COUNT"))).toBe("si");
  });

  it("writes the level counts at BINS, in order, BIN_COUNT of them", () => {
    const first = constant("BINS");
    const count = constant("BIN_COUNT");

    expect(
      Array.from({ length: count }, (_, i) => written.get(first + i)),
    ).toStrictEqual(Array.from({ length: count }, (_, i) => `ab${i + 1}`));
    expect(first + count).toBeLessThanOrEqual(stats);
  });

  it.each([
    ["BAND_MID", "e"],
    ["BAND_SIDE", "q"],
    ["BAND_CROSS", "c"],
  ])("writes the seven band sums at %s, in order", (name, sum) => {
    const first = constant(name);

    expect(
      Array.from({ length: 7 }, (_, i) => written.get(first + i)),
    ).toStrictEqual(Array.from({ length: 7 }, (_, i) => `${sum}${i + 1}`));
  });

  it("writes the loudness slices right after STATS", () => {
    const offset = /poke\(stats, peek\(kslices, i\), (\d+) \+ i\)/.exec(
      genexpr,
    );

    expect(Number(offset?.[1])).toBe(stats);
  });

  it("fits the stats and the most slices in the 20 ms buffer at 44.1 kHz", () => {
    expect(stats + constant("MAX_SLICES")).toBeLessThanOrEqual(0.02 * 44100);
  });

  it("keeps as many slices as listener.js reads", () => {
    expect(genexpr).toContain(`Data kslices(${constant("MAX_SLICES")});`);
    expect(genexpr).toContain(`si < ${constant("MAX_SLICES")}`);
  });
});
