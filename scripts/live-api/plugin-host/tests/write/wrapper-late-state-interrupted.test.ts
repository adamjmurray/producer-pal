// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// What a late-state write does when something else happens meanwhile, and the
// verdict of the nudge.

import { beforeEach, describe, expect, it } from "vitest";
import { blobStoredForm, loadWrapper } from "../wrapper-test-helpers.ts";
import { setup, START, type Setup } from "./late-state-rig.ts";

describe("wrapper learning step that is interrupted", () => {
  // Run to the nudge's first send, then call `during`, then finish.
  const nudged = (s: Setup, during: () => void): void => {
    let fired = false;

    s.start(0.5);
    s.finish(() => {
      if (!fired && s.plugin.sends.length === 2) {
        fired = true;
        during();
      }
    });
  };

  it("sends nothing to another plug-in loaded mid-wait, and learns nothing", () => {
    const s = setup({ lateMs: 0 });

    nudged(s, () => {
      s.rig.plug.current = "Other";
    });

    // The write and the nudge's first send; no third.
    expect(s.plugin.sends).toStrictEqual([
      [1, 0.5],
      [1, 0.1],
    ]);
    expect(s.rig.run("lag.late")).toBeNull();
    expect(s.replies()).toHaveLength(1);
    s.expectDown();
  });

  it("learns nothing and sends nothing more when a plug-in is swapped before the first read", () => {
    const s = setup({ lateMs: 0 });

    s.start(0.5);
    s.finish(() => {
      s.rig.plug.current = "Other";
    });

    expect(s.plugin.sends).toStrictEqual([[1, 0.5]]);
    expect(s.tries()).toBe(0);
    s.expectDown();
  });

  it("learns nothing and sends nothing when a restore lands mid-wait", () => {
    const s = setup({ lateMs: 0 });

    nudged(s, () => {
      s.rig.stored.state = blobStoredForm("v=0.9");
      s.rig.run("onStoredChange()");
    });

    // The write and the nudge's first send; the restore ends it there. What
    // the plug-in holds is the restored state, which is already stored.
    expect(s.plugin.sends).toHaveLength(2);
    expect(s.late()).toBeNull();
    expect(s.replies()).toStrictEqual([
      { success: true, params: [{ ok: true, index: 1 }], sent: [1] },
    ]);
    expect(s.rig.writes).toStrictEqual([]);
    s.expectDown();
  });

  it("answers a restore mid-wait as a plain set does", () => {
    // What a request does when a restore lands during it is unchanged: it saves
    // what the plug-in holds, and says nothing more. (Here before it reads.)
    const outcome = (op: string) => {
      const s = setup({ lateMs: 0 });

      s.start(0.5, op);
      s.finish(() => {
        if (s.time.now === START + 1000) {
          s.rig.stored.state = blobStoredForm("v=0.9");
          s.rig.run("onStoredChange()");
        }
      });

      return { replies: s.replies(), writes: s.rig.writes };
    };

    expect(outcome("write")).toStrictEqual(outcome("set"));
  });

  it("doesn't overwrite a request that arrives mid-wait", () => {
    const s = setup({ lateMs: 0 });
    let sent = false;

    s.start(0.5);
    s.finish(() => {
      if (!sent && s.plugin.sends.length === 2) {
        sent = true;
        // Not queued: it runs at once, as any request does.
        s.start(0.9, "set", { old: 0.1 });
      }
    });

    expect(s.plugin.value).toBe(0.9);
    expect(s.plugin.sends.map(([, value]) => value)).toStrictEqual([
      0.5, 0.1, 0.9,
    ]);
    expect(s.late()).toBeNull();
    expect(s.replies()).toHaveLength(2);
    s.expectDown();
  });

  it("puts the param back when the nudge's first send throws", () => {
    const s = setup({ lateMs: 0 });

    s.rig.run(`
      globalThis.RealOutlet = outlet;
      globalThis.count = 0;
      outlet = (...args) => {
        if (++count === 2) throw new Error("vst~ gone");
        return RealOutlet(...args);
      };
    `);
    s.write(0.5);

    expect(s.plugin.sends).toStrictEqual([[1, 0.5]]);
    expect(s.replies()).toHaveLength(1);
    expect(s.late()).toBeNull();
    s.expectDown();
  });

  it("tries to put the param back when its second send throws", () => {
    const s = setup({ lateMs: 0 });

    s.rig.run(`
      globalThis.RealOutlet = outlet;
      globalThis.count = 0;
      outlet = (...args) => {
        if (++count === 3) throw new Error("vst~ gone");
        return RealOutlet(...args);
      };
    `);
    s.write(0.5);

    expect(s.replies()[0]?.success).toBe(true);
    expect(s.late()).toBeNull();
    s.expectDown();
  });

  it("learns nothing when the state can't be read, and still replies", () => {
    const s = setup({ lateMs: 0 });

    s.rig.run(`
      globalThis.RealStateOf = stateOf;
      globalThis.reads = 0;
      stateOf = () => {
        if (++reads > 1) throw new Error("busy");
        return RealStateOf();
      };
    `);
    s.write(0.5);

    expect(s.replies()).toHaveLength(1);
    expect(s.late()).toBeNull();
    s.expectDown();
  });

  it("reports a failed save and still comes down", () => {
    const s = setup({ lateMs: 250 });

    s.rig.failWrites.on = true;
    s.write(0.5);

    expect(s.replies()).toStrictEqual([
      expect.objectContaining({
        success: true,
        stateError: "could not save the plug-in state: boom",
      }),
    ]);
    s.expectDown();
  });
});

describe("wrapper while a slow write waits", () => {
  let s: Setup;

  beforeEach(() => {
    s = setup({ lateMs: 250 });
    s.start(0.5);
  });

  it("keeps the window edit's flush and the restore check from reading", () => {
    s.rig.run(`
      globalThis.read = 0;
      globalThis.RealRead = readState;
      readState = () => { read++; return RealRead(); };
      markEdited();
      flushEdit();
      restoreCheck = { stored: "x", blob: "x", tries: 1, fast: 0, ran: false, touched: false };
      checkRestore();
    `);

    expect(s.rig.run("read")).toBe(0);
    expect(s.rig.run("edited")).toBe(true);
    // Flushed later, once the request has saved.
    expect(s.rig.run("editTask.scheduledWith")).toBe(300);
    expect(s.rig.run("restoreCheckTask.scheduledWith")).toBe(50);
  });

  it("holds the stop-of-playback save", () => {
    s.rig.run(`
      globalThis.reads = 0;
      globalThis.RealStateOf = stateOf;
      stateOf = () => { reads++; return RealStateOf(); };
      playing = true;
      edited = true;
      onTransport(["is_playing", 0]);
    `);

    expect(s.rig.run("reads")).toBe(0);
    expect(s.rig.writes).toHaveLength(0);
  });
});

describe("wrapper window edit debounce", () => {
  it.each([
    ["not known yet", null, 300],
    ["on time", false, 300],
    ["late", true, 1500],
  ])("for a plug-in %s", (_name, late, ms) => {
    const s = setup({ lateMs: 0 });

    s.rig.run(
      `lag = { plugin: "Plug", late: ${JSON.stringify(late)}, tries: 0 }; markEdited();`,
    );

    expect(s.rig.run("editTask.scheduledWith")).toBe(ms);
  });
});

describe("wrapper write that keeps what it sent", () => {
  it("records the value a write kept, with its old value and steps", () => {
    const held = [0.3, 0.3];
    const rig = loadWrapper("Plug", (...args) => {
      if (args[1] === "get") {
        const index = args[2] as number;
        const value = held[index - 1] as number;
        const shown = (value * 72 - 60).toFixed(2);

        rig.run(`pval(${index}, ${value}, "${shown} dB")`);
      } else if (typeof args[1] === "number") {
        held[args[1] - 1] = args[2] as number;
      }
    });

    rig.run('pname("A", "B")');
    rig.run(
      `writeParams([{ name: "B", text: "-6 dB", number: -6 }]); globalThis.kept = [...sentParams.values()];`,
    );

    const kept = rig.run("kept") as {
      index: number;
      old: number;
      value: number;
      steps: number;
    }[];

    expect(kept).toHaveLength(1);
    expect(kept[0]?.index).toBe(2);
    expect(kept[0]?.old).toBe(0.3);
    expect(kept[0]?.value).toBeCloseTo(0.75, 5);
    // Every sample shows a different number.
    expect(kept[0]?.steps).toBeGreaterThan(100);
  });
});

describe("wrapper nudge verdict", () => {
  const verdict = (
    before: string,
    s: string,
    e: string,
    f: string,
    quick = true,
  ): unknown =>
    loadWrapper().run(
      `nudgeVerdict(${[before, s, e, f].map((x) => JSON.stringify(x)).join(", ")}, ${quick})`,
    );
  const base = "aaaaTaaaa";

  it("is late when the early read is the new state, noise aside", () => {
    expect(verdict("bbbbTbbbb", base, base, base)).toBe(true);
  });

  it("counts the places beside a changed one as noise", () => {
    // The early read differs from the fresh one one place from where that
    // differs from the next fresh one.
    expect(verdict("aaaaTbaaa", base, "aaaaTbaaa", "aaaaUaaaa")).toBe(true);
  });

  it("is normal when the early read is the old state", () => {
    expect(verdict("bbbbTbbbb", base, "bbbbTbbbb", base)).toBe(false);
  });

  it("is late when the early read showed it, but came too late", () => {
    expect(verdict("bbbbTbbbb", base, "bbbbTbbbb", base, false)).toBe(true);
  });

  it("is unknown when the early read is neither", () => {
    expect(verdict("bbbbTbbbb", base, "cccccccc".padEnd(9, "c"), base)).toBe(
      null,
    );
  });

  const many = "a".repeat(200);

  it.each([
    ["has another length", base, base, base, base + "a"],
    ["differs in many places", many, many, many, "b".repeat(200)],
    ["can't be read", base, base, base, null],
  ])("is unknown when the fresh state %s", (_name, before, s, e, f) => {
    const rig = loadWrapper();
    const json = [before, s, e, f].map((x) => JSON.stringify(x)).join(", ");

    rig.run(`globalThis.v = nudgeVerdict(${json});`);

    expect(rig.run("v")).toBeNull();
  });
});
