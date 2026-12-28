// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { code, constant } from "./listener-rig-test-helpers.ts";

// listener.genexpr and listener.js share the stats buffer's layout by hand:
// this holds the two in step.
const genexpr = readFileSync(
  join(
    import.meta.dirname,
    "../../../../../max-for-live-device/listener/listener.genexpr",
  ),
  "utf8",
);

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

  it("writes every slot below STATS once, and past it only the snap's number", () => {
    expect([...written.keys()].toSorted((a, b) => a - b)).toStrictEqual([
      ...Array.from({ length: stats }, (_, i) => i),
      constant("SNAP"),
    ]);
  });

  it("writes the snap's number last, after the slices", () => {
    expect(constant("SNAP")).toBe(stats + 2 * constant("MAX_SLICES"));
    expect(written.get(constant("SNAP"))).toBe("snap");
    expect(genexpr.lastIndexOf("poke(stats,")).toBe(
      genexpr.indexOf(`poke(stats, snap, ${constant("SNAP")});`),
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

  it("writes the slice peaks after room for the most loudness slices", () => {
    const offset = /poke\(stats, peek\(pslices, i\), (\d+) \+ i\)/.exec(
      genexpr,
    );

    expect(Number(offset?.[1])).toBe(stats + constant("MAX_SLICES"));
  });

  it("fits the stats and the most slices and peaks in the buffer at 44.1 kHz", () => {
    expect(code).toContain('"buffer~", bufferName, BUFFER_MS, 1)');
    expect(constant("SNAP")).toBeLessThan(
      (constant("BUFFER_MS") / 1000) * 44100,
    );
  });

  it("writes and resets a slice's peak wherever it does its power", () => {
    const count = (pattern: RegExp): number =>
      [...genexpr.matchAll(pattern)].length;

    expect(count(/poke\(kslices,/g)).toBe(2);
    expect(count(/poke\(pslices,/g)).toBe(2);
    expect(
      count(/poke\(kslices, ks \/ kc, si\);\s*poke\(pslices, sp, si\);/g),
    ).toBe(2);
    // Every sample counts toward the peak, before its slice can close.
    expect(genexpr).toMatch(
      /^kc = kc \+ 1;\nsp = max\(sp, ap\);\nif \(kc >= samplerate \* 0\.1\)/m,
    );
    expect(count(/\bks = 0;/g)).toBe(2);
    expect(count(/\bks = 0; kc = 0; sp = 0;/g)).toBe(2);
  });

  it("measures the audio as late as listener.js allows for, and passes it on time", () => {
    const seconds = Number(
      /^lateby = samplerate \* ([\d.]+);/m.exec(genexpr)?.[1],
    );
    const room = Number(/^Delay dl\((\d+)\), dr\(\1\);/m.exec(genexpr)?.[1]);

    expect(seconds * 1000).toBe(constant("MEASURE_LATE_MS"));
    expect(room).toBeGreaterThan(seconds * 192_000);
    expect(genexpr).toMatch(
      /^l = dl\.read\(lateby\);\nr = dr\.read\(lateby\);/m,
    );
    expect(genexpr).toMatch(/^out1 = in1;\nout2 = in2;/m);
  });

  it("keeps as many slices as listener.js reads", () => {
    expect(genexpr).toContain(`Data kslices(${constant("MAX_SLICES")});`);
    expect(genexpr).toContain(`Data pslices(${constant("MAX_SLICES")});`);
    expect(genexpr).toContain(`si < ${constant("MAX_SLICES")}`);
  });
});
