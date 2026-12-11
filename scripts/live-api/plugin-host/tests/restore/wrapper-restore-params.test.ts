// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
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
});
