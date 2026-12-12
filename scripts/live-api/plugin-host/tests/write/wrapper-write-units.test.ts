// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { loadWrapper } from "../wrapper-test-helpers.ts";

interface Landed {
  ok: boolean;
  display?: string;
  scale?: number;
  floor?: boolean;
  value?: number;
  error?: string;
  kind?: string;
}

// One param, "P", whose display is a function of its 0-1 value. `start` is
// where it sits before the write; `rest` gets where it sits after.
function writeTo(
  display: (value: number) => string,
  start: number,
  entry: object,
  rest: { at?: number } = {},
): Landed {
  let current = start;
  const rig = loadWrapper("Plug", (...args) => {
    if (args[1] === "get") {
      rig.run(`pval(1, ${current}, ${JSON.stringify(display(current))})`);
    } else if (typeof args[2] === "number") {
      current = args[2];
    }
  });

  rig.run('pname("P")');

  // Through JSON, as a reply goes: the result is from another realm.
  const [result] = JSON.parse(
    rig.run(
      `JSON.stringify(writeParams(${JSON.stringify([{ name: "P", ...entry }])}))`,
    ) as string,
  ) as Landed[];

  rest.at = current;

  return result as Landed;
}

const fixed = (n: number): string => n.toFixed(2);

// 20 Hz to 20 kHz, in kHz from 1000 Hz up.
const hzOrKhz = (v: number): string => {
  const hz = 20 * 1000 ** v;

  return hz < 1000 ? `${hz.toFixed(1)} Hz` : `${(hz / 1000).toFixed(2)} kHz`;
};

const khz = (v: number): string => `${(0.02 + v * 19.98).toFixed(3)} kHz`;
const seconds = (v: number): string => `${(v * 4).toFixed(3)} s`;
const decibels = (v: number): string => `${(v * 72 - 60).toFixed(2)} dB`;
const plain = (v: number): string => (v * 100).toFixed(2);
const secs = (v: number): string => `${(v * 4).toFixed(3)} sec`;

// A synced rate: note fractions up to 0.5, then Hz.
const fractionsThenHz = (v: number): string =>
  v < 0.25 ? "1/16" : v < 0.5 ? "1/8T" : `${(20 + v * 100).toFixed(1)} Hz`;
// Plain numbers up to 0.5, then percent.
const plainThenPercent = (v: number): string =>
  v < 0.5 ? v.toFixed(2) : `${(v * 100).toFixed(0)} %`;

function shownNumber(landed: Landed): number {
  return Number.parseFloat(landed.display ?? "NaN");
}

describe("wrapper write of a bare number", () => {
  it("reads it in kHz when the param shows kHz", () => {
    const landed = writeTo(khz, 0.5, { text: "3", number: 3, bare: true });

    expect(landed.ok).toBe(true);
    expect(landed.display).toMatch(/kHz$/);
    expect(shownNumber(landed)).toBeCloseTo(3, 2);
    expect(landed.scale).toBe(1000);
  });

  it("reads it in thousands when the param shows a bare k", () => {
    const landed = writeTo((v) => `${(0.02 + v * 19.98).toFixed(3)}k`, 0.5, {
      text: "3",
      number: 3,
      bare: true,
    });

    expect(landed.ok).toBe(true);
    expect(shownNumber(landed)).toBeCloseTo(3, 2);
    expect(landed.scale).toBe(1000);
  });

  it("reads it in s when the param shows s", () => {
    const landed = writeTo(seconds, 0.2, {
      text: "0.8",
      number: 0.8,
      bare: true,
    });

    expect(landed.display).toMatch(/s$/);
    expect(shownNumber(landed)).toBeCloseTo(0.8, 2);
    expect(landed.scale).toBe(1000);
  });

  it("reads it in Hz when the param shows Hz", () => {
    const landed = writeTo(hzOrKhz, 0.1, {
      text: "300",
      number: 300,
      bare: true,
    });

    expect(landed.display).toMatch(/Hz$/);
    expect(shownNumber(landed)).toBeCloseTo(300, 0);
    expect(landed.scale).toBeUndefined();
  });

  it("goes by the unit shown before the write when the range switches to kHz", () => {
    const fromKhz = writeTo(hzOrKhz, 0.9, { text: "2", number: 2, bare: true });

    expect(fromKhz.display).toMatch(/kHz$/);
    expect(shownNumber(fromKhz)).toBeCloseTo(2, 1);

    const fromHz = writeTo(hzOrKhz, 0.1, {
      text: "2000",
      number: 2000,
      bare: true,
    });

    expect(fromHz.display).toMatch(/kHz$/);
    expect(shownNumber(fromHz)).toBeCloseTo(2000 / 1000, 1);
  });

  it("clamps at the end of the range, in the unit shown", () => {
    const landed = writeTo(khz, 0.5, { text: "50", number: 50, bare: true });

    expect(landed.display).toBe("20.000 kHz");
  });

  it("leaves a dB display alone", () => {
    const landed = writeTo(decibels, 0.5, {
      text: "-6",
      number: -6,
      bare: true,
    });

    expect(shownNumber(landed)).toBeCloseTo(-6, 1);
    expect(landed.scale).toBeUndefined();
  });

  it("leaves a plain number display alone", () => {
    const landed = writeTo(plain, 0.5, { text: "75", number: 75, bare: true });

    expect(shownNumber(landed)).toBeCloseTo(75, 1);
    expect(landed.scale).toBeUndefined();
  });

  it("leaves a display with no number before the write alone", () => {
    const landed = writeTo(
      (v) => (v < 0.1 ? "Off" : `${(v * 100).toFixed(2)} ms`),
      0,
      { text: "50", number: 50, bare: true },
    );

    expect(shownNumber(landed)).toBeCloseTo(50, 1);
    expect(landed.scale).toBeUndefined();
  });

  it("takes text that matches a display before any unit reading", () => {
    const landed = writeTo(fixed, 0.5, {
      text: "0.25",
      number: 0.25,
      bare: true,
    });

    expect(landed.display).toBe("0.25");
    expect(landed.scale).toBeUndefined();
  });
});

describe("wrapper write of a number with a unit", () => {
  it("keeps 3 kHz on a kHz display", () => {
    const landed = writeTo(khz, 0.5, { text: "3 kHz", number: 3000 });

    expect(shownNumber(landed)).toBeCloseTo(3, 2);
    expect(landed.scale).toBeUndefined();
  });

  it("keeps 3000 Hz on a kHz display", () => {
    const landed = writeTo(khz, 0.5, { text: "3000 Hz", number: 3000 });

    expect(shownNumber(landed)).toBeCloseTo(3, 2);
  });

  it("keeps 800 ms on an s display", () => {
    const landed = writeTo(seconds, 0.2, { text: "800 ms", number: 800 });

    expect(shownNumber(landed)).toBeCloseTo(0.8, 2);
  });

  it("keeps 0.8 s on an s display", () => {
    const landed = writeTo(seconds, 0.2, { text: "0.8 s", number: 800 });

    expect(shownNumber(landed)).toBeCloseTo(0.8, 2);
  });

  it("refuses a unit the param doesn't show, leaving it as it was", () => {
    let current = 0.3;
    const rig = loadWrapper("Plug", (...args) => {
      if (args[1] === "get") {
        rig.run(`pval(1, ${current}, ${JSON.stringify(hzOrKhz(current))})`);
      } else if (typeof args[2] === "number") {
        current = args[2];
      }
    });

    rig.run('pname("P")');

    // Through JSON, as a reply goes: the result is from another realm.
    const [landed] = JSON.parse(
      rig.run(
        'JSON.stringify(writeParams([{ name: "P", text: "500 ms", number: 500 }]))',
      ) as string,
    ) as Landed[];

    expect(landed).toStrictEqual({
      ok: false,
      kind: "nomatch",
      error: "wrong unit: the param shows Hz/kHz, not ms",
    });
    expect(current).toBe(0.3);
  });

  it("finds a number between the last one shown and an end showing none", () => {
    const landed = writeTo((v) => (v === 1 ? "+inf dB" : decibels(v)), 0.5, {
      text: "11.9 dB",
      number: 11.9,
    });

    expect(shownNumber(landed)).toBeCloseTo(11.9, 1);
  });

  it("takes any unit on a param whose unit it doesn't know", () => {
    const landed = writeTo((v) => `${(v * 10).toFixed(2)} x`, 0.5, {
      text: "50 %",
      number: 50,
    });

    expect(landed.ok).toBe(true);
    expect(landed.display).toBe("10.00 x");
  });
});

describe("wrapper write of a unit on a param with samples that name none", () => {
  const ms = { text: "500 ms", number: 500 };
  const wrong = (shown: string): object => ({
    ok: false,
    kind: "nomatch",
    error: `wrong unit: the param shows ${shown}, not ms`,
  });

  it("refuses ms on note fractions and Hz, naming only Hz", () => {
    const rest: { at?: number } = {};

    expect(writeTo(fractionsThenHz, 0.9, ms, rest)).toStrictEqual(wrong("Hz"));
    expect(rest.at).toBe(0.9);
  });

  it("refuses ms on bare numbers and %", () => {
    const rest: { at?: number } = {};

    expect(writeTo(plainThenPercent, 0.9, ms, rest)).toStrictEqual(wrong("%"));
    expect(rest.at).toBe(0.9);
  });

  it("refuses a dotted or triplet fraction the same way", () => {
    const display = (v: number): string =>
      v < 0.2 ? "1/8D" : v < 0.4 ? "1/4." : v < 0.6 ? "1/16t" : `${v} Hz`;

    expect(writeTo(display, 0.9, ms)).toStrictEqual(wrong("Hz"));
  });

  // Shaped like u-he ColourCopy's "Time Base": a word after the fraction, and
  // seconds with no leading zero.
  const timeBase = (v: number): string =>
    v < 0.25 ? "1/8 dot" : v < 0.5 ? "1/2 trip" : v < 0.75 ? ".001s" : ".1s";

  it("refuses Hz on fractions with a trailing word and seconds", () => {
    const landed = writeTo(timeBase, 0.1, { text: "440 Hz", number: 440 });

    expect(landed.error).toBe("wrong unit: the param shows s, not Hz");
  });

  it("writes a time on that param", () => {
    const landed = writeTo(timeBase, 0.1, { text: "0.1 s", number: 100 });

    expect(landed.display).toBe(".1s");
  });

  it("writes by the number when only bare numbers are shown", () => {
    const landed = writeTo(plain, 0.2, { text: "50 ms", number: 50 });

    expect(landed.ok).toBe(true);
    expect(landed.display).toBe("50.00");
  });

  it("writes by the number when only note fractions are shown", () => {
    const display = (v: number): string => (v < 0.5 ? "1/16" : "1/8T");
    const landed = writeTo(display, 0.2, { text: "1 ms", number: 1 });

    expect(landed.ok).toBe(true);
  });

  it("writes when another unit it doesn't know is shown", () => {
    const display = (v: number): string =>
      v < 0.5 ? `${(v * 10).toFixed(2)} x` : `${(20 + v * 100).toFixed(1)} Hz`;
    const landed = writeTo(display, 0.2, ms);

    expect(landed.error).toBeUndefined();
  });

  it("writes when a sample shows the asked kind next to fractions", () => {
    const display = (v: number): string =>
      v < 0.25 ? "1/16" : `${(v * 1000).toFixed(0)} ms`;
    const landed = writeTo(display, 0.9, { text: "600 ms", number: 600 });

    expect(landed.display).toBe("600 ms");
  });

  it("refuses -inf dB the same way", () => {
    const rest: { at?: number } = {};
    const landed = writeTo(
      fractionsThenHz,
      0.9,
      { text: "-inf dB", number: -70 },
      rest,
    );

    expect(landed.error).toBe("wrong unit: the param shows Hz, not dB");
    expect(rest.at).toBe(0.9);
  });
});

describe("wrapper write on a param that shows sec", () => {
  it("lands 500 ms on 0.500 sec", () => {
    const landed = writeTo(secs, 0.9, { text: "500 ms", number: 500 });

    expect(shownNumber(landed)).toBeCloseTo(0.5, 2);
  });

  it("lands 0.8 sec on 0.800 sec", () => {
    const landed = writeTo(secs, 0.9, { text: "0.8 sec", number: 800 });

    expect(shownNumber(landed)).toBeCloseTo(0.8, 2);
  });

  it("reads a bare number in sec", () => {
    const landed = writeTo(secs, 0.9, { text: "0.8", number: 0.8, bare: true });

    expect(shownNumber(landed)).toBeCloseTo(0.8, 2);
    expect(landed.scale).toBe(1000);
  });

  it("refuses a percent", () => {
    const landed = writeTo(secs, 0.9, { text: "50 %", number: 50 });

    expect(landed.error).toBe("wrong unit: the param shows sec, not %");
  });

  it("takes secs and seconds as seconds too", () => {
    for (const unit of ["secs", "second", "seconds"]) {
      const landed = writeTo((v) => `${(v * 4).toFixed(3)} ${unit}`, 0.9, {
        text: "500 ms",
        number: 500,
      });

      expect(shownNumber(landed)).toBeCloseTo(0.5, 2);
    }
  });
});

// 0-1 shown as a bare number, like Valhalla Supermassive's Mix in its AU build.
const mix = (v: number): string => v.toFixed(2);

describe("wrapper write of a number past a param that shows plain numbers", () => {
  const through = (entry: object): { landed: Landed; at: () => number } => {
    const rest: { at?: number } = {};
    const landed = writeTo(mix, 0.5, entry, rest);

    return { landed, at: () => rest.at as number };
  };

  it("refuses 30% instead of setting the maximum, naming what it shows", () => {
    const { landed, at } = through({ text: "30%", number: 30 });

    expect(landed).toStrictEqual({
      ok: false,
      kind: "nomatch",
      error:
        '"30%" is out of range; the param shows plain numbers from 0.00 to 1.00, with no unit',
    });
    expect(at()).toBe(0.5);
  });

  it("refuses a bare number past the range the same way", () => {
    const { landed, at } = through({ text: "5", number: 5, bare: true });

    expect(landed.ok).toBe(false);
    expect(landed.error).toContain('"5" is out of range');
    expect(at()).toBe(0.5);
  });

  it("refuses a number below the range", () => {
    const { landed } = through({ text: "-3", number: -3, bare: true });

    expect(landed.error).toContain("from 0.00 to 1.00");
  });

  it("still takes a number inside the range", () => {
    const { landed } = through({ text: "0.3", number: 0.3, bare: true });

    expect(landed.display).toBe("0.30");
  });

  it("takes a number past the end by less than half the last digit", () => {
    const { landed } = through({ text: "1.004", number: 1.004, bare: true });

    expect(landed.ok).toBe(true);
    expect(landed.display).toBe("1.00");
  });

  it("judges how far past an end by that end's own last digit", () => {
    // 0.000 at the bottom, a whole number at the top.
    const wide = (v: number): string => (v === 1 ? "10" : (v * 10).toFixed(3));
    const landed = writeTo(wide, 0.5, {
      text: "10.2",
      number: 10.2,
      bare: true,
    });

    expect(landed.ok).toBe(true);
    expect(landed.display).toBe("10");
    expect(writeTo(wide, 0.5, { text: "11", number: 11, bare: true }).ok).toBe(
      false,
    );
  });

  it("still takes the nearest end on a param that shows a unit", () => {
    const landed = writeTo((v) => `${(v * 100).toFixed(1)} %`, 0.5, {
      text: "150 %",
      number: 150,
    });

    expect(landed.ok).toBe(true);
    expect(landed.display).toBe("100.0 %");
  });
});

describe("wrapper write of -inf", () => {
  // -144 dB at 0 up to 6 dB at 1: nothing shows -inf.
  const floorDb = (v: number): string => `${(v * 150 - 144).toFixed(1)} dB`;

  it("takes the sample showing -inf dB", () => {
    const landed = writeTo((v) => (v === 0 ? "-inf dB" : decibels(v)), 0.5, {
      text: "-inf dB",
      number: -70,
    });

    expect(landed.display).toBe("-inf dB");
    expect(landed.floor).toBeUndefined();
  });

  it("lands on the lowest number when no value shows -inf", () => {
    const landed = writeTo(floorDb, 0.5, { text: "-inf dB", number: -70 });

    expect(landed.ok).toBe(true);
    expect(landed.display).toBe("-144.0 dB");
    expect(landed.floor).toBe(true);
  });

  it("takes bare -inf the same way", () => {
    const landed = writeTo(floorDb, 0.5, { text: "-inf" });

    expect(landed.display).toBe("-144.0 dB");
    expect(landed.floor).toBe(true);
  });

  it("finds the lowest of a param whose display falls as the value rises", () => {
    const landed = writeTo((v) => `${(6 - v * 150).toFixed(1)} dB`, 0.5, {
      text: "-inf dB",
      number: -70,
    });

    expect(landed.display).toBe("-144.0 dB");
  });

  it("refuses a unit the param doesn't show", () => {
    const landed = writeTo(hzOrKhz, 0.5, { text: "-inf dB", number: -70 });

    expect(landed.ok).toBe(false);
    expect(landed.error).toBe("wrong unit: the param shows Hz/kHz, not dB");
  });

  it("says what the param shows when it shows no numbers", () => {
    const landed = writeTo((v) => (v < 0.5 ? "Off" : "On"), 0.5, {
      text: "-inf dB",
      number: -70,
    });

    expect(landed.ok).toBe(false);
    expect(landed.error).toContain("nothing displays");
  });

  it("doesn't look for a lowest end on a display that rises and falls", () => {
    // 50L down to C, then up to 50R.
    const pan = (v: number): string =>
      v === 0.5
        ? "C"
        : `${Math.round(Math.abs(v - 0.5) * 100)}${v < 0.5 ? "L" : "R"}`;
    const landed = writeTo(pan, 0.25, { text: "-inf" });

    expect(landed.ok).toBe(false);
    expect(landed.kind).toBe("nomatch");
    expect(landed.floor).toBeUndefined();
  });

  it("takes a sample showing -inf with a Unicode minus", () => {
    const landed = writeTo((v) => (v === 0 ? "−inf dB" : decibels(v)), 0.5, {
      text: "-inf dB",
      number: -70,
    });

    expect(landed.display).toBe("−inf dB");
    expect(landed.floor).toBeUndefined();
  });

  it("reads a Unicode minus in what was asked", () => {
    const landed = writeTo(floorDb, 0.5, { text: "−inf dB" });

    expect(landed.display).toBe("-144.0 dB");
    expect(landed.floor).toBe(true);
  });

  it("leaves +inf alone", () => {
    const landed = writeTo(floorDb, 0.5, { text: "+inf dB" });

    expect(landed.ok).toBe(false);
    expect(landed.floor).toBeUndefined();
  });
});

describe("wrapper write that can't read the param", () => {
  interface Rig2 {
    run: (code: string) => unknown;
    sent: unknown[];
    current: () => number;
  }

  // One param "P" at 0.3. `answer` says whether the nth `get` is answered.
  function rigWith(answer: (n: number) => boolean | "throw"): Rig2 {
    let current = 0.3;
    let gets = 0;
    const sent: unknown[] = [];
    const rig = loadWrapper("Plug", (...args) => {
      if (args[1] === "get") {
        const reply = answer(++gets);

        if (reply === "throw") {
          throw new Error("vst~ gone");
        }

        if (reply) {
          rig.run(`pval(1, ${current}, ${JSON.stringify(decibels(current))})`);
        }
      } else if (args[1] === 1) {
        sent.push(args[2]);
        current = args[2] as number;
      }
    });

    rig.run('pname("P")');

    return { run: rig.run, sent, current: () => current };
  }

  const write = (text: string, number?: number): string =>
    `JSON.stringify(writeParams([{ name: "P", text: ${JSON.stringify(text)}, number: ${number} }]))`;

  it("moves nothing when the first read gets no answer", () => {
    const rig = rigWith((n) => n > 1);

    const [landed] = JSON.parse(rig.run(write("Banana")) as string) as Landed[];

    expect(landed).toStrictEqual({
      ok: false,
      kind: "unreadable",
      error: "the plug-in gave no value for this param, so it wasn't moved",
    });
    expect(rig.sent).toStrictEqual([]);
    expect(rig.current()).toBe(0.3);
  });

  it("puts the param back when a read throws mid-search", () => {
    const rig = rigWith((n) => (n === 50 ? "throw" : true));

    const [landed] = JSON.parse(rig.run(write("-6 dB")) as string) as Landed[];

    expect(landed).toStrictEqual({
      ok: false,
      kind: "failed",
      error: "vst~ gone",
    });
    expect(rig.sent.length).toBeGreaterThan(0);
    expect(rig.current()).toBe(0.3);
  });

  it("leaves the param at the written value on success", () => {
    const rig = rigWith(() => true);

    const [landed] = JSON.parse(
      rig.run(write("-6 dB", -6)) as string,
    ) as Landed[];

    expect(landed?.ok).toBe(true);
    expect(rig.current()).toBeCloseTo(0.75, 5);
    expect(rig.current()).toBe(landed?.value);
  });

  it("puts the param back when nothing matches", () => {
    const rig = rigWith(() => true);

    const [landed] = JSON.parse(rig.run(write("Banana")) as string) as Landed[];

    expect(landed?.ok).toBe(false);
    expect(landed?.error).toContain("nothing displays");
    expect(rig.sent.every((value) => Number.isFinite(value))).toBe(true);
    expect(rig.current()).toBe(0.3);
  });
});
