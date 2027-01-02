// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { code, constant } from "./helpers/analyzer-script-test-helpers.ts";

// analyzer.genexpr and analyzer.js share the stats buffer's layout by hand:
// this holds the two in step.
const genexpr = readFileSync(
  join(
    import.meta.dirname,
    "../../../../../max-for-live-device/analyzer/analyzer.genexpr",
  ),
  "utf8",
);

// Every `poke(stats, <value>, base + <index>)`: index in the piece -> value.
function pokes(): Map<number, string> {
  const out = new Map<number, string>();

  for (const [, value, index] of genexpr.matchAll(
    /poke\(stats,\s*([^,()]+),\s*base \+ (\d+)\)/g,
  )) {
    expect(out.has(Number(index))).toBe(false);
    out.set(Number(index), value!.trim());
  }

  return out;
}

describe("analyzer.genexpr and analyzer.js stats layout", () => {
  const stats = constant("STATS");
  const written = pokes();

  it("writes every number of a piece once", () => {
    expect([...written.keys()].toSorted((a, b) => a - b)).toStrictEqual(
      Array.from({ length: constant("ENDED_AT") + 1 }, (_, i) => i),
    );
    expect(constant("START")).toBe(stats);
  });

  it("writes where a piece was heard where analyzer.js looks for it", () => {
    expect(
      ["START", "END", "CERTAIN", "HEARD", "TRANSPORT_RUN", "ENDED_AT"].map(
        (name) => written.get(constant(name)),
      ),
    ).toStrictEqual([
      "whole + from - before * perSample",
      "whole + lastp + perSample",
      "known && !mixed",
      "heard",
      "runs",
      "counter",
    ]);
  });

  it("writes the header where analyzer.js looks for it, the piece count last", () => {
    expect(genexpr).toContain(`poke(stats, counter, ${constant("COUNTER")});`);
    expect(genexpr).toContain(`poke(stats, heard, ${constant("RUNNING")});`);
    expect(genexpr).toContain(`% ${constant("COUNTER_WRAP")};`);

    const count = genexpr.indexOf(
      `poke(stats, pieces, ${constant("WRITTEN")});`,
    );

    expect(count).toBeGreaterThan(genexpr.lastIndexOf("base + "));
  });

  it("puts the pieces where analyzer.js looks for them, and leaves room for all", () => {
    const [at, pieces, size] = ["PIECES_AT", "PIECES", "PIECE_SIZE"].map(
      constant,
    ) as [number, number, number];

    expect(genexpr).toContain(`base = ${at} + (pieces % ${pieces}) * ${size};`);
    expect(code).toContain('"buffer~", bufferName, BUFFER_MS, 1)');
    expect(at + pieces * size).toBeLessThan(
      (constant("BUFFER_MS") / 1000) * 32_000,
    );
    expect(constant("SLICES_AT")).toBeGreaterThan(constant("ENDED_AT"));
    expect(constant("SLICES_AT") + 2 * constant("MAX_SLICES")).toBe(size);
  });

  it("writes the slots analyzer.js reads by name where it expects them", () => {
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

  it("writes the loudness slices, then their peaks", () => {
    const at = constant("SLICES_AT");

    expect(genexpr).toContain(
      `poke(stats, peek(kslices, i), base + ${at} + i)`,
    );
    expect(genexpr).toContain(
      `poke(stats, peek(pslices, i), base + ${at + constant("MAX_SLICES")} + i)`,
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
      /^kc = kc \+ 1;\nsp = max\(sp, ap\);\nif \(kc >= slicelen\)/m,
    );
    expect(count(/\bks = 0;/g)).toBe(2);
    expect(count(/\bks = 0; kc = 0; sp = 0;/g)).toBe(2);
  });

  it("measures the audio a vector late, and passes it on time", () => {
    const room = Number(/^Delay dl\((\d+)\), dr\(\1\);/m.exec(genexpr)?.[1]);

    expect(room).toBeGreaterThan(65);
    expect(genexpr).toMatch(/^l = dl\.read\(65\);\nr = dr\.read\(65\);/m);
    expect(genexpr).toMatch(/^out1 = in1;\nout2 = in2;/m);
  });

  it("has room for all the latency analyzer.js may ask it to allow for", () => {
    const room = Number(/^Delay ph\((\d+)\), bt\(\1\);/m.exec(genexpr)?.[1]);

    expect(room).toBeGreaterThan(constant("MAX_LATE") + 64);
  });

  it("keeps as many slices as analyzer.js reads", () => {
    expect(genexpr).toContain(`Data kslices(${constant("MAX_SLICES")});`);
    expect(genexpr).toContain(`Data pslices(${constant("MAX_SLICES")});`);
    expect(genexpr).toContain(`si < ${constant("MAX_SLICES")}`);
  });
});
