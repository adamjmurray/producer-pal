// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  blobState,
  DEFAULTS,
  EDITED,
  type Rig,
  SAVED,
  loadWrapper,
} from "../wrapper-test-helpers.ts";

interface ParamRig extends Rig {
  /** Param index -> the value the plug-in holds */
  values: Record<number, number>;
  /** Each [index, value] the wrapper sent the plug-in */
  sets: [number, number][];
}

// A plug-in with named params that answers reads and echoes writes, as vst~
// does. onRestore runs as the plug-in takes a restore.
function plugWithParams(
  onRestore: (values: Record<number, number>) => void = () => {},
): ParamRig {
  const values: Record<number, number> = { 1: 0.1, 2: 0.2, 3: 0.3 };
  const sets: [number, number][] = [];
  const echo = (index: unknown): unknown =>
    rig.run(`pval(${String(index)}, ${String(values[Number(index)])}, "x")`);
  const rig = loadWrapper("Plug", (_outlet, message, value) => {
    if (message === "get") {
      echo(value);
    } else if (typeof message === "number") {
      values[message] = Number(value);
      sets.push([message, Number(value)]);
      echo(message);
    }
  });
  const patcher = rig.run("patcher") as {
    newdefault: (...args: unknown[]) => { message: (...a: unknown[]) => void };
  };
  const make = patcher.newdefault;

  patcher.newdefault = (...args) => {
    const box = make(...args);

    return {
      message: (name, ...rest) => {
        box.message(name, ...rest);

        if (name === "dictionary") {
          onRestore(values);
        }
      },
    };
  };

  rig.run('state.names = ["Cutoff", "Res", "Drive"]');
  rig.mirror.state = DEFAULTS;
  rig.stored.state = SAVED;
  rig.run("makeRestorer()");

  return { ...rig, values, sets };
}

// The restore check's last sample of a try, at the end of its window.
const check = (rig: Rig): void => {
  rig.run(
    "restoredAt = 0; makeRestorer(); if (restoreCheck) { restoreCheck.started = 0; restoreCheck.samples = 99; } checkRestore();",
  );
};

const revertTask = (rig: Rig): { scheduledWith: number | null } =>
  rig.run("revertTask") as { scheduledWith: number | null };

// A slot's write to the plug-in, as pval sees its echo.
const automate = (rig: ParamRig, index: number, value: number): void => {
  rig.values[index] = value;
  rig.run(`pval(${String(index)}, ${String(value)}, "x")`);
};

describe("wrapper restore reads the plug-in's params", () => {
  it("doesn't count its own reads as edits, so an ignored restore is retried", () => {
    const rig = plugWithParams();

    rig.restores.take = false;
    rig.run("adoptStored()");

    expect(rig.run("edited")).toBe(false);
    expect(rig.run("busy")).toBe(0);

    rig.restores.take = true;
    check(rig);

    expect(rig.posts.join("")).toContain("restore ignored, retrying");
    expect(rig.mirror.state).toBe(SAVED);
  });
});

describe("wrapper sets back params a plug-in drops after a restore", () => {
  // The restore lands in the call and moves params 1 and 2.
  const restoring = (): ParamRig =>
    plugWithParams((values) => {
      values[1] = 0.6;
      values[2] = 0.7;
    });

  // The plug-in goes back to its old values and state.
  const drop = (rig: ParamRig): void => {
    rig.values[1] = 0.1;
    rig.values[2] = 0.2;
    rig.mirror.state = EDITED;
  };

  it("sets back the params that moved, REVERT_CHECK_MS after the restore", () => {
    const rig = restoring();

    rig.run("restoreStored()");
    expect(revertTask(rig).scheduledWith).toBe(rig.run("REVERT_CHECK_MS"));
    expect(rig.run("edited")).toBe(false);

    drop(rig);
    rig.run("undoRevert()");

    expect(rig.sets).toStrictEqual([
      [1, 0.6],
      [2, 0.7],
    ]);
    expect(rig.posts.join("")).toContain(
      "Plug dropped its restored state, so 2 param(s) were set back",
    );
    expect(rig.run("busy")).toBe(0);
    // The echoes of setting them back aren't edits either.
    expect(rig.run("edited")).toBe(false);
  });

  it("doesn't watch a plug-in whose params didn't move in the call", () => {
    const rig = plugWithParams();

    rig.run("restoreStored()");

    expect(revertTask(rig).scheduledWith).toBeNull();
    expect(rig.run("revert")).toBeNull();
  });

  it("writes nothing when the plug-in's state hasn't changed since", () => {
    const rig = restoring();

    rig.run("restoreStored()");
    rig.values[1] = 0.1;
    rig.run("undoRevert()");

    expect(rig.sets).toStrictEqual([]);
  });

  it("writes nothing when a request wrote since, or is in flight", () => {
    const rig = restoring();

    rig.run("restoreStored()");
    drop(rig);
    rig.run("writeSeq++");
    rig.run("undoRevert()");

    expect(rig.sets).toStrictEqual([]);

    rig.run("makeRestorer(); restoreStored()");
    drop(rig);
    rig.run("busy++");
    rig.run("undoRevert()");
    rig.run("busy--");

    expect(rig.sets).toStrictEqual([]);
  });

  it("writes nothing once the plug-in is unloaded", () => {
    const rig = restoring();

    rig.run("restoreStored()");
    drop(rig);
    rig.plug.current = null;
    rig.run("undoRevert()");

    expect(rig.sets).toStrictEqual([]);
  });

  describe("a param a slot drives", () => {
    // Params 1 and 3 are on slots, 2 is not; the restore moves all three.
    const slotted = (): ParamRig => {
      const rig = plugWithParams((values) => {
        values[1] = 0.6;
        values[2] = 0.7;
        values[3] = 0.8;
      });

      rig.run("slotOfIndex.set(1, 1); slotOfIndex.set(3, 2)");

      return rig;
    };

    const dropAll = (rig: ParamRig): void => {
      drop(rig);
      rig.values[3] = 0.3;
    };

    it("is left alone once its slot wrote, with no post", () => {
      const rig = slotted();

      rig.run("playing = true; restoreStored()");
      automate(rig, 1, 0.25);
      rig.mirror.state = EDITED;
      rig.run("undoRevert()");

      expect(rig.sets).toStrictEqual([]);
      expect(rig.posts.join("")).not.toContain("set back");
    });

    it("is set back while Live plays if its slot didn't write", () => {
      const rig = slotted();

      rig.run("playing = true; restoreStored()");
      dropAll(rig);
      automate(rig, 1, 0.25);
      rig.run("undoRevert()");

      expect(rig.sets).toStrictEqual([
        [2, 0.7],
        [3, 0.8],
      ]);
      expect(rig.posts.join("")).toContain("so 2 param(s) were set back");
    });

    it("is set back while stopped when its slot last wrote before the note", () => {
      const rig = slotted();

      rig.run("slotWroteAt.set(1, Date.now() - 1000); restoreStored()");
      dropAll(rig);
      rig.run("undoRevert()");

      expect(rig.sets).toStrictEqual([
        [1, 0.6],
        [2, 0.7],
        [3, 0.8],
      ]);
    });

    it("is left alone when its slot wrote since, just after a stop", () => {
      const rig = slotted();

      rig.run("restoreStored()");
      dropAll(rig);
      // A held value from the slot, inside STOP_GRACE_MS.
      rig.run("stoppedAt = Date.now()");
      automate(rig, 1, 0.1);
      rig.run("undoRevert()");

      expect(rig.sets).toStrictEqual([
        [2, 0.7],
        [3, 0.8],
      ]);
    });

    // Known gap: a stopped plug-in that echoes the restored value after the
    // call, while the slot's dial holds that value, reads as a slot write.
    it("is left alone when stopped and an echo after the call matches its dial", () => {
      const rig = slotted();

      rig.dials.slotdial1 = 0.6;
      rig.run("restoreStored()");
      rig.run('pval(1, 0.6, "x")');
      dropAll(rig);
      rig.run("undoRevert()");

      expect(rig.sets).toStrictEqual([
        [2, 0.7],
        [3, 0.8],
      ]);
    });
  });
});

describe("wrapper retries a restore ignored while slots write", () => {
  // Param 1 is on a slot. Live restores (an undo) and the plug-in ignores it,
  // on a clock the test moves.
  const undoIgnored = ({ play = true } = {}): ParamRig => {
    const rig = plugWithParams();

    rig.restores.take = false;
    rig.run(`
      globalThis.clock = 100000; Date.now = () => clock;
      slotOfIndex.set(1, 1); playing = ${String(play)};
      globalThis.reads = 0;
      const realGetParam = getParam;
      getParam = (index) => { reads++; return realGetParam(index); };
      restoreStored(); reads = 0;
    `);

    return rig;
  };

  // Slot 1 writes, moving the plug-in's state.
  const slotsMove = (rig: ParamRig, n: number): void => {
    rig.run("clock += 20");
    automate(rig, 1, 0.5 + n / 100);
    rig.mirror.state = blobState(`AUTOMATED${n}`);
  };

  // A sample this long into the current try.
  const sampleAt = (rig: Rig, ms: number): void => {
    rig.run(
      `clock = restoreCheck.started + ${ms}; makeRestorer(); checkRestore();`,
    );
  };

  // The try's last sample, this long into it.
  const decideAt = (rig: Rig, ms: number): void => {
    rig.run(
      `clock = restoreCheck.started + ${ms}; restoreCheck.samples = 99; makeRestorer(); checkRestore();`,
    );
  };

  const reads = (rig: Rig): unknown => rig.run("reads");

  it("retries at the quick pace, reading params only at the decision, and lands", () => {
    const rig = undoIgnored();

    slotsMove(rig, 1);
    sampleAt(rig, 50);
    sampleAt(rig, 150);

    expect(reads(rig)).toBe(0);
    expect(rig.restored).toHaveLength(1);

    rig.restores.take = true;
    sampleAt(rig, 250);

    expect(rig.restored).toHaveLength(2);
    expect(rig.posts.join("")).toContain("restore ignored, retrying");
    expect(rig.mirror.state).toBe(SAVED);
    expect(rig.run("restoreCheck")).toBeNull();
  });

  // A dial turn: a retry would set its param back under the dial.
  it("isn't retried over a stopped write that matches its slot's dial", () => {
    const rig = undoIgnored({ play: false });

    rig.dials.slotdial1 = 0.51;
    slotsMove(rig, 1);
    decideAt(rig, 260);

    expect(rig.restored).toHaveLength(1);
    expect(reads(rig)).toBe(0);

    decideAt(rig, 3010);

    expect(rig.restored).toHaveLength(1);
    expect(rig.run("restoreFailed")).toBe(true);
  });

  // Flat automation, or a slot sending the value its param holds.
  describe("when the state reads as before the restore", () => {
    const slotResends = (rig: ParamRig): void => {
      rig.run("clock += 20");
      automate(rig, 1, 0.1);
    };

    it("retries it if only slot-written params moved", () => {
      const rig = undoIgnored();

      slotResends(rig);
      decideAt(rig, 260);

      expect(rig.restored).toHaveLength(2);
    });

    // A late plug-in can read unchanged with its params already moved.
    it("doesn't retry it if another param moved", () => {
      const rig = undoIgnored();

      rig.values[2] = 0.7;
      slotResends(rig);
      decideAt(rig, 260);

      expect(rig.restored).toHaveLength(1);
      expect(rig.run("restoreCheck.slow")).toBe(true);
    });
  });

  it("doesn't retry quickly when a param no slot wrote moved, and ends as before", () => {
    const rig = undoIgnored();

    // Taken late: param 2 moved too.
    rig.values[2] = 0.7;
    slotsMove(rig, 1);
    decideAt(rig, 260);

    expect(rig.restored).toHaveLength(1);
    expect(rig.run("restoreCheck.slow")).toBe(true);

    const read = reads(rig);

    decideAt(rig, 1000);

    expect(rig.restored).toHaveLength(1);
    expect(reads(rig)).toBe(read);

    decideAt(rig, 3010);

    expect(rig.restored).toHaveLength(1);
    expect(rig.run("restoreFailed")).toBe(true);
    expect(rig.posts.join("")).toContain(
      "Plug may have ignored its saved state",
    );
  });

  // Taken late, moving only param 1, which its slot then writes over: it
  // looks ignored each time, at 250, 750 and 1750 ms.
  it("restores one taken late 3 more times at most, then ends as before", () => {
    const rig = undoIgnored();

    for (const [n, ms] of [260, 510, 1010].entries()) {
      rig.values[1] = 0.9;
      slotsMove(rig, n);
      decideAt(rig, ms);
    }

    expect(rig.restored).toHaveLength(4);

    slotsMove(rig, 9);
    decideAt(rig, 260);

    expect(rig.restored).toHaveLength(4);

    decideAt(rig, 3010);

    expect(rig.restored).toHaveLength(4);
    expect(rig.run("restoreFailed")).toBe(true);
  });

  it.each([
    ["a window edit pending", "edited = true"],
    ["a change that touched it", "restoreCheck.touched = true"],
  ])("isn't retried, with no read, over %s", (_, block) => {
    const rig = undoIgnored();

    slotsMove(rig, 1);
    rig.run(block);
    decideAt(rig, 260);

    expect(rig.restored).toHaveLength(1);
    expect(reads(rig)).toBe(0);
  });

  it("waits for a request in flight", () => {
    const rig = undoIgnored();

    slotsMove(rig, 1);
    rig.run("busy = 1");
    decideAt(rig, 260);

    expect(rig.restored).toHaveLength(1);
    expect(reads(rig)).toBe(0);

    rig.run("busy = 0");
    decideAt(rig, 260);

    expect(rig.restored).toHaveLength(2);
  });

  it("waits the settle window with no plug-in to read", () => {
    const rig = undoIgnored();

    slotsMove(rig, 1);
    rig.plug.current = null;
    decideAt(rig, 260);

    expect(rig.restored).toHaveLength(1);
    expect(reads(rig)).toBe(0);
  });

  it("waits the settle window with no params read before the restore", () => {
    const rig = undoIgnored();

    rig.run("restoreCheck.shown = new Map()");
    slotsMove(rig, 1);
    decideAt(rig, 260);

    expect(rig.restored).toHaveLength(1);
  });
});
