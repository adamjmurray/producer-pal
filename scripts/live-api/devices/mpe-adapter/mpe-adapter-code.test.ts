// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { describe, expect, it } from "vitest";

const code = readFileSync(
  join(
    import.meta.dirname,
    "../../../../max-for-live-device/mpe-adapter/adapter.js",
  ),
  "utf8",
);

interface Rig {
  /** Feeds MIDI bytes in; returns what came out since the last call. */
  midi: (...bytes: number[]) => number[];
  /** Runs one ticker update; returns what came out. */
  tick: () => number[];
  /** Parameter values by varname. */
  values: Record<string, number>;
  ticking: () => boolean;
  lookups: string[];
}

// Globals Max's v8 defines before the script runs. Non-configurable, as there:
// a top-level const, let or function of the same name fails the load.
const MAX_GLOBALS = [
  "patcher",
  "outlet",
  "Task",
  "messnamed",
  "post",
  "autowatch",
  "inlets",
  "outlets",
] as const;

function maxContext(
  globals: Partial<Record<(typeof MAX_GLOBALS)[number], unknown>>,
): vm.Context {
  const sandbox = {};

  for (const name of MAX_GLOBALS) {
    Object.defineProperty(sandbox, name, {
      value: globals[name] ?? (() => {}),
      writable: true,
      enumerable: true,
      configurable: false,
    });
  }

  return vm.createContext(sandbox);
}

// Runs adapter.js against stand-ins for Max's outlet, Task and patcher.
function loadAdapter(
  values: Record<string, number> = {},
  source: string = code,
): Rig {
  let out: number[] = [];
  const lookups: string[] = [];
  const task = { fn: () => {}, running: false };

  class Task {
    interval = 0;
    constructor(fn: () => void) {
      task.fn = fn;
    }

    get running(): boolean {
      return task.running;
    }

    repeat(): void {
      task.running = true;
    }

    cancel(): void {
      task.running = false;
    }
  }

  const all: Record<string, number> = { bendrange: 48, ...values };
  const context = maxContext({
    Task,
    outlet: (_index: number, byte: number) => out.push(byte),
    patcher: {
      getnamed: (name: string) => {
        lookups.push(name);

        return { getvalueof: () => [all[name] ?? 0] };
      },
    },
  });

  vm.runInContext(source, context);

  const take = () => {
    const taken = out;

    out = [];

    return taken;
  };

  return {
    midi: (...bytes) => {
      for (const byte of bytes) {
        vm.runInContext(`msg_int(${byte})`, context);
      }

      return take();
    },
    tick: () => {
      task.fn();

      return take();
    },
    values: all,
    ticking: () => task.running,
    lookups,
  };
}

// Live's reset of channel 1 before a note-on, then E3's note-on.
const RESET = [0xe1, 0, 64, 0xd1, 0, 0xb1, 74, 0];
const E3_ON = [0x91, 64, 100];

function bend(channel: number, value: number): number[] {
  return [0xe0 | channel, value & 0x7f, value >> 7];
}

describe("adapter.js", () => {
  it("passes the clip's own messages through unchanged at 0", () => {
    const rig = loadAdapter();
    const clip = [...RESET, ...E3_ON, ...bend(1, 9000), 0xd1, 30, 0x81, 64, 0];

    expect(rig.midi(...clip)).toStrictEqual(clip);
  });

  it("sends the bend before the note-on, after Live's reset", () => {
    const rig = loadAdapter({ bend64: 2 });

    // 2 of 48 semitones is 341 above centre.
    expect(rig.midi(...RESET, ...E3_ON)).toStrictEqual([
      ...RESET,
      ...bend(1, 8192 + 341),
      ...E3_ON,
    ]);
  });

  it("follows Bend Range", () => {
    const rig = loadAdapter({ bend64: 2, bendrange: 2 });

    expect(rig.midi(...RESET, ...E3_ON).slice(8, 11)).toStrictEqual(
      bend(1, 16383),
    );
  });

  it("adds to the clip's own values, clamped", () => {
    const rig = loadAdapter({ bend64: 2, pressure64: 0.5, slide64: 1 });

    rig.midi(...RESET, ...E3_ON);

    expect(rig.midi(...bend(1, 9000))).toStrictEqual(bend(1, 9341));
    expect(rig.midi(0xd1, 100)).toStrictEqual([0xd1, 127]);
    expect(rig.midi(0xb1, 74, 10)).toStrictEqual([0xb1, 74, 127]);
  });

  it("leaves other pitches alone", () => {
    const rig = loadAdapter({ bend64: 2 });

    expect(rig.midi(0x92, 60, 100, ...bend(2, 8192))).toStrictEqual([
      0x92,
      60,
      100,
      ...bend(2, 8192),
    ]);
  });

  it("sends only what changed while a note is held", () => {
    const rig = loadAdapter({ pressure64: 0.5 });

    rig.midi(...RESET, ...E3_ON);
    expect(rig.ticking()).toBe(true);
    expect(rig.tick()).toStrictEqual([]);

    rig.values.pressure64 = 1;
    expect(rig.tick()).toStrictEqual([0xd1, 127]);
  });

  it("keeps the offset through the release tail, until the next note-on", () => {
    const rig = loadAdapter({ bend64: 2 });

    rig.midi(...RESET, ...E3_ON, 0x81, 64, 0);

    // After note-off: the param still drives the channel, and adds to Live's.
    rig.values.bend64 = 4;
    expect(rig.tick()).toStrictEqual(bend(1, 8192 + 683));
    expect(rig.midi(...bend(1, 9000))).toStrictEqual(bend(1, 9683));

    // C3 takes the channel: back to Live's own values, C3's params at 0.
    expect(rig.midi(...RESET, 0x91, 60, 100)).toStrictEqual([
      ...bend(1, 8192 + 683),
      0xd1,
      0,
      0xb1,
      74,
      0,
      ...bend(1, 8192),
      0x91,
      60,
      100,
    ]);
  });

  it("handles running status and system bytes", () => {
    const rig = loadAdapter({ bend64: 2 });

    // A clock byte mid-message, then a second note-on on the running status.
    expect(rig.midi(0x91, 60, 0xf8, 100, 64, 100)).toStrictEqual([
      0xf8,
      0x91,
      60,
      100,
      ...bend(1, 8192 + 341),
      0x91,
      64,
      100,
    ]);
  });

  // Checked on the source: whether node:vm refuses the clash depends on the
  // Node version, but Max always does, and then the device passes no MIDI.
  it("declares nothing under a Max global's name", () => {
    const declared = [
      ...code.matchAll(/^(?:const|let|var|function|class)\s+(\w+)/gm),
    ].map((match) => match[1]);

    expect(declared).not.toHaveLength(0);
    expect(
      declared.filter((name) =>
        (MAX_GLOBALS as readonly unknown[]).includes(name),
      ),
    ).toStrictEqual([]);
  });

  it("expands running status on a one-data-byte message", () => {
    expect(loadAdapter().midi(0xd1, 30, 40)).toStrictEqual([
      0xd1, 30, 0xd1, 40,
    ]);
  });

  it("passes sysex through", () => {
    expect(loadAdapter().midi(0xf0, 0x7e, 0x01, 0xf7)).toStrictEqual([
      0xf0, 0x7e, 0x01, 0xf7,
    ]);
  });

  it("clamps a negative bend at 0", () => {
    const rig = loadAdapter({ bend64: -48 });

    rig.midi(...RESET, ...E3_ON);

    expect(rig.midi(...bend(1, 100))).toStrictEqual(bend(1, 0));
  });

  it("passes a velocity-0 note-on through, keeping the channel's pitch", () => {
    const rig = loadAdapter({ bend64: 2 });

    rig.midi(...E3_ON);

    expect(rig.midi(60, 0)).toStrictEqual([0x91, 60, 0]);

    rig.values.bend64 = 4;
    expect(rig.tick()).toStrictEqual(bend(1, 8192 + 683));
  });

  it("offsets one pitch on two channels", () => {
    expect(
      loadAdapter({ bend64: 2 }).midi(...E3_ON, 0x92, 64, 100),
    ).toStrictEqual([
      ...bend(1, 8192 + 341),
      ...E3_ON,
      ...bend(2, 8192 + 341),
      0x92,
      64,
      100,
    ]);
  });

  it("sends nothing on a tick before any note-on", () => {
    expect(loadAdapter({ bend64: 2 }).tick()).toStrictEqual([]);
  });

  it("looks up each parameter box once", () => {
    const rig = loadAdapter();

    rig.midi(...E3_ON);
    rig.tick();
    rig.tick();

    expect(rig.lookups.toSorted()).toStrictEqual([
      "bend64",
      "bendrange",
      "pressure64",
      "slide64",
    ]);
  });
});
