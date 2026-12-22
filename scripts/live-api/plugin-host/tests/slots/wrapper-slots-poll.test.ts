// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { blobState, loadWrapper, type Rig } from "../wrapper-test-helpers.ts";

interface ParamRig extends Rig {
  /** Param index -> the value the plug-in holds */
  values: Record<number, number>;
}

/**
 * A stopped wrapper whose plug-in answers param reads, slot 1 driving param 1.
 * Its state is saved, and a clock the test moves stands in for Date.now.
 * @returns The rig
 */
function paramRig(): ParamRig {
  const values: Record<number, number> = { 1: 0.1, 2: 0.2, 3: 0.3 };
  const rig = loadWrapper("Plug", (_outlet, message, index) => {
    if (message === "get") {
      rig.run(`pval(${String(index)}, ${String(values[Number(index)])}, "x")`);
    }
  });

  rig.run('state.names = ["Cutoff", "Res", "Drive"]');
  rig.run("globalThis.clock = 100000; Date.now = () => clock;");
  rig.run(
    'lastSaved = stateOf(); savedAt = clock; routeSlots({ "1": { index: 1 } })',
  );

  return { ...rig, values };
}

// The plug-in's state, its params as they are now.
const sync = (rig: ParamRig): void => {
  rig.mirror.state = blobState(JSON.stringify(rig.values));
};

const poll = (rig: Rig): void => {
  rig.run("clock += 2000; pollState();");
};

/**
 * Slots play their automation, then Live stops. As Live starts it: the first
 * value lands while stopped and misses the dial (a slot edit), Live reports
 * playing 20 ms later, and that edit's flush adopts the state.
 * @param rig - The rig
 * @param during - Runs after the flush, mid-playback
 * @param indexes - The params slots write (a test can drop one in `during`)
 */
function automatedPlayback(
  rig: ParamRig,
  during: () => void = () => {},
  indexes: number[] = [1],
): void {
  const write = (value: number): void => {
    for (const index of indexes) {
      rig.values[index] = value;
      rig.run(`pval(${index}, ${value}, "x")`);
    }

    sync(rig);
  };

  write(0.5);
  rig.run('clock += 20; onTransport(["is_playing", 1])');
  write(0.6);
  rig.run("clock += 300; flushEdit()");
  during();

  for (const value of [0.7, 0.8]) {
    rig.run("clock += 500");
    write(value);
  }

  rig.run('clock += 100; onTransport(["is_playing", 0])');
}

// Counts param reads in readCount.
const countReads = (rig: Rig): void => {
  rig.run(
    "globalThis.readCount = 0; globalThis.realRead ??= readSavedParams; readSavedParams = () => { readCount++; return realRead(); };",
  );
};

// Polls for 8 s after a stop: the first ones skip while slots just wrote.
const polls = (rig: Rig): void => {
  for (let i = 0; i < 4; i++) {
    poll(rig);
  }
};

describe("wrapper poll after slot writes", () => {
  it("adds no undo step for a plain automated playback", () => {
    const rig = paramRig();

    sync(rig);
    rig.run("lastSaved = stateOf()");
    poll(rig);
    automatedPlayback(rig);
    polls(rig);

    expect(rig.writes).toHaveLength(0);
    expect(rig.run("lastSaved === stateOf()")).toBe(true);
    // The compare read params; their echoes weren't edits.
    expect(rig.run("savedParams.of === lastSaved")).toBe(true);
    expect(rig.run("edited")).toBe(false);
  });

  it("keeps the baseline across a start whose first value missed the dial", () => {
    const rig = paramRig();

    poll(rig);
    automatedPlayback(rig, () => {
      expect(rig.writes).toHaveLength(0);
      expect(rig.run("savedParams.of === lastSaved")).toBe(true);
    });
    rig.values[2] = 0.9;
    sync(rig);
    polls(rig);

    expect(rig.writes).toHaveLength(1);
  });

  it("saves a preset picked just after a stop that sends no param change", () => {
    const rig = paramRig();

    poll(rig);
    automatedPlayback(rig);
    rig.run("clock += 500");
    rig.values[2] = 0.9;
    sync(rig);
    polls(rig);

    expect(rig.writes).toHaveLength(1);
  });

  it("saves a preset picked during playback that sends no param change", () => {
    const rig = paramRig();

    poll(rig);
    automatedPlayback(rig, () => {
      rig.values[3] = 0.9;
    });
    polls(rig);

    expect(rig.writes).toHaveLength(1);
  });

  it("takes a change to slots' params only as saved", () => {
    const rig = paramRig();

    poll(rig);
    automatedPlayback(rig);
    rig.run('routeSlots({ "1": { index: 1 }, "2": { index: 2 } })');
    // Now slot-driven: its move is the slot's.
    rig.values[2] = 0.9;
    sync(rig);
    polls(rig);

    expect(rig.writes).toHaveLength(0);
  });

  it("compares a param no longer slot-driven as any other", () => {
    const rig = paramRig();

    rig.run('routeSlots({ "1": { index: 1 }, "2": { index: 2 } })');
    poll(rig);
    automatedPlayback(rig);
    rig.run('routeSlots({ "1": { index: 1 } })');
    rig.values[2] = 0.9;
    sync(rig);
    polls(rig);

    expect(rig.writes).toHaveLength(1);
  });

  it("ignores a param slots wrote, though its slot was unmapped since", () => {
    const rig = paramRig();
    const indexes = [1, 2];

    rig.run('routeSlots({ "1": { index: 1 }, "2": { index: 2 } })');
    poll(rig);
    // Live undoes slot 2's map mid-playback; readSlots() drops it.
    automatedPlayback(
      rig,
      () => {
        indexes.pop();
        rig.run('routeSlots({ "1": { index: 1 } })');
      },
      indexes,
    );
    polls(rig);

    expect(rig.writes).toHaveLength(0);
  });

  it("ignores a slot that sent only its first value before it was unmapped", () => {
    const rig = paramRig();

    rig.run('routeSlots({ "1": { index: 1 }, "2": { index: 2 } })');
    poll(rig);
    rig.values[1] = 0.5;
    rig.values[2] = 0.5;
    rig.run('pval(1, 0.5, "x"); pval(2, 0.5, "x")');
    sync(rig);
    rig.run('clock += 20; onTransport(["is_playing", 1])');
    rig.run('routeSlots({ "1": { index: 1 } })');
    rig.values[1] = 0.6;
    rig.run('pval(1, 0.6, "x"); clock += 300; flushEdit()');
    rig.values[1] = 0.7;
    rig.run('clock += 500; pval(1, 0.7, "x")');
    sync(rig);
    rig.run('clock += 100; onTransport(["is_playing", 0])');
    polls(rig);

    expect(rig.writes).toHaveLength(0);
  });

  it("reads no params to compare after a failed restore", () => {
    const rig = paramRig();

    poll(rig);
    poll(rig);
    automatedPlayback(rig);
    rig.run("restoreFailed = true");
    countReads(rig);
    rig.values[2] = 0.9;
    sync(rig);
    // The first poll that runs after the stop adopts without reading.
    poll(rig);

    expect(rig.writes).toHaveLength(0);
    expect(rig.run("lastSaved === stateOf()")).toBe(true);
    expect(rig.run("readCount")).toBe(0);
  });

  it("takes the change as saved with no baseline, as before", () => {
    const rig = paramRig();

    automatedPlayback(rig);
    rig.values[2] = 0.9;
    sync(rig);
    polls(rig);

    expect(rig.writes).toHaveLength(0);
  });

  it("misses a change that moves no param (known gap)", () => {
    const rig = paramRig();

    poll(rig);
    automatedPlayback(rig);
    rig.mirror.state = blobState("WAVETABLE");
    polls(rig);

    expect(rig.writes).toHaveLength(0);
  });

  it("reads params for a baseline only with slots mapped, once per state", () => {
    const rig = paramRig();

    countReads(rig);
    poll(rig);
    poll(rig);
    poll(rig);
    expect(rig.run("readCount")).toBe(1);

    rig.run("routeSlots({})");
    rig.mirror.state = blobState("OTHER");
    rig.run('saveState("poll")');
    poll(rig);
    expect(rig.run("readCount")).toBe(1);
  });

  it("takes no baseline while a restore is unconfirmed or settling", () => {
    const rig = paramRig();

    rig.run("restoreCheck = {}; clock += 2000; saveState('poll')");
    expect(rig.run("savedParams")).toBeNull();

    rig.run("restoreCheck = null; restoredAt = clock; saveState('poll')");
    expect(rig.run("savedParams")).toBeNull();

    rig.run("clock += 4000; pollState()");
    expect(rig.run("savedParams")).not.toBeNull();
  });

  // The first value lands on the dial: a slot write, so no start is adopted.
  it.each([
    ["adds no undo step for", false, 0],
    ["saves a param-less preset after", true, 1],
  ])(
    "%s a playback whose first value matches the dial",
    (_title, preset, writes) => {
      const rig = paramRig();

      rig.dials.slotdial1 = 0.5;
      poll(rig);
      automatedPlayback(rig);

      if (preset) {
        rig.values[2] = 0.9;
        sync(rig);
      }

      polls(rig);

      expect(rig.writes).toHaveLength(writes);
    },
  );

  it("reads nothing during stepped automation, and compares after the stop", () => {
    const rig = paramRig();

    poll(rig);
    countReads(rig);
    rig.run('onTransport(["is_playing", 1])');

    // A step every 2.5 s, each gap long enough for a poll.
    for (let step = 0; step < 40; step++) {
      rig.values[1] = step / 40;
      // A preset picked mid-playback, with no param change.
      rig.values[2] = step >= 20 ? 0.9 : 0.2;
      rig.run(`clock += 100; pval(1, ${step / 40}, "x")`);
      sync(rig);
      rig.run("clock += 2400; pollState();");
    }

    expect(rig.run("readCount")).toBe(0);
    expect(rig.writes).toHaveLength(0);

    rig.run('onTransport(["is_playing", 0])');
    poll(rig);

    expect(rig.run("readCount")).toBe(1);
    expect(rig.writes).toHaveLength(1);
  });
});
