// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Slot dials follow the plug-in's window, on a generated device and a plug-in
// host alike.

import { beforeEach, describe, expect, it } from "vitest";
import { bakedRig, type BakedRig } from "./baked-rig.ts";

describe("wrapper dials following the plug-in", () => {
  let b: BakedRig;

  // The plug-in reports param 10 (slot 1) moving to 0.8, as a window edit does.
  const echo = (index = 10, value = 0.8): void => {
    b.rig.run(`pval(${index}, ${value}, "x")`);
  };

  const settle = (): void => {
    b.rig.run("followSettled()");
  };

  beforeEach(() => {
    b = bakedRig();
    // The dial sits at 0.2.
    b.rig.dials.slotdial1 = 0.2;
  });

  describe("noting echoes", () => {
    it("waits 300 ms of quiet, and starts the wait again on each echo", () => {
      echo();

      expect(b.rig.run("followTask.scheduledWith")).toBe(300);

      // A later echo cancels the wait and starts it again.
      b.rig.run("followTask.scheduledWith = 20");
      echo(11, 0.3);
      echo(11, 0.4);

      expect(b.rig.run("followTask.scheduledWith")).toBe(300);

      expect(b.rig.run("pendingFollow.size")).toBe(2);
      expect(b.rig.run("pendingFollow.get(11)")).toBe(0.4);
      expect(b.log().filter((l) => l.endsWith("echoes start"))).toHaveLength(1);
    });

    it("ignores a param no dial drives", () => {
      echo(99);

      expect(b.rig.run("pendingFollow.size")).toBe(0);
      expect(b.rig.run("followTask.scheduledWith")).toBeNull();
    });

    it("ignores the check's own reads", () => {
      b.rig.run("checking = true");
      echo();

      expect(b.rig.run("pendingFollow.size")).toBe(0);
    });

    it("waits as long as an edit does on a late plug-in", () => {
      b.rig.run("lag = { plugin: loadedPlugin(), late: true, tries: 0 }");
      echo();

      expect(b.rig.run("followTask.scheduledWith")).toBe(1500);
    });

    // It runs inside vst~'s output: reading vst~ there on every automation
    // echo stopped a relaunched clip's envelope from moving its param.
    it("doesn't read vst~ for an automation echo", () => {
      b.rig.run("playing = true");
      b.rig.run(`
        const vst = this.patcher.getnamed("vst");
        const read = vst.getattr;
        globalThis.vstReads = 0;
        vst.getattr = (...args) => { vstReads++; return read(...args); };
      `);
      echo();

      expect(b.rig.run("vstReads")).toBe(0);
    });

    it("sets a plug-in host's slot dial, found by the slot's name", () => {
      const host = bakedRig(null);

      host.live.params = ["Device On", "Slot 001", "Slot 002"];
      host.rig.dials.slotdial2 = 0.2;
      host.rig.run('routeSlots({ "2": { index: 10 } }); pval(10, 0.8, "x")');
      host.rig.run("followSettled()");

      expect(host.rig.writes).toHaveLength(1);
      expect(host.requests[0]?.body.values).toStrictEqual([[2, 0.8]]);
    });
  });

  describe("settling", () => {
    it("saves the state and sets the dials that differ from the plug-in", () => {
      echo();
      echo(11, 0.5);
      b.rig.dials.slotdial2 = 0.5; // already in step
      settle();

      expect(b.rig.writes).toHaveLength(1);
      expect(b.requests).toHaveLength(1);
      expect(b.requests[0]?.body.values).toStrictEqual([[1, 0.8]]);
      expect(b.requests[0]?.body.expect).toStrictEqual([[1, 0.2]]);
      expect(b.rig.run("pendingFollow.size")).toBe(0);
      expect(b.rig.run("followChecks")).toBe(1);
      expect(b.log().some((l) => l.includes("setting 1 of 2"))).toBe(true);
    });

    it("waits while a write holds the state, and keeps the echoes", () => {
      echo();
      b.rig.run("holding = 1");
      settle();

      expect(b.rig.writes).toHaveLength(0);
      expect(b.requests).toHaveLength(0);
      expect(b.rig.run("pendingFollow.size")).toBe(1);
      expect(b.rig.run("followTask.scheduledWith")).toBe(300);

      b.rig.run("holding = 0");
      settle();

      expect(b.rig.writes).toHaveLength(1);
    });

    it("sets nothing when every dial already holds its param", () => {
      echo(10, 0.2);
      settle();

      expect(b.requests).toHaveLength(0);
      expect(b.rig.writes).toHaveLength(0);
      expect(b.log().at(-1)).toMatch(/none of 1$/);
    });

    it("leaves out a value that isn't a number", () => {
      b.rig.run("pendingFollow.set(10, NaN)");
      settle();

      expect(b.requests).toHaveLength(0);
    });

    it("leaves out a dial Live has no param for", () => {
      b.live.params = ["Device On"];
      echo();
      settle();

      expect(b.requests).toHaveLength(0);
    });

    it("logs an error and carries on when the check fails", () => {
      b.live.failCount = true;
      echo();
      settle();

      expect(b.log().at(-1)).toMatch(/error no count$/);
      expect(b.rig.run("checking")).toBe(false);
    });
  });

  describe("when it doesn't follow", () => {
    // Why the check didn't follow, with nothing set or saved.
    const skippedWhy = (): string | undefined => {
      echo();
      settle();

      expect(b.requests).toHaveLength(0);
      expect(b.live.calls).toHaveLength(0);
      expect(b.rig.writes).toHaveLength(0);

      return /skipped: (.*)$/.exec(b.log().at(-2) ?? "")?.[1];
    };

    it("skips while Live plays", () => {
      b.rig.run("playing = true");
      expect(skippedWhy()).toBe("playing");
    });

    it("skips for 1 s after a stop", () => {
      b.rig.run("stoppedAt = Date.now() - 900");
      expect(skippedWhy()).toBe("playing");
    });

    it("follows again once the stop is over", () => {
      b.rig.run("stoppedAt = Date.now() - 1000");
      echo();
      settle();

      expect(b.requests).toHaveLength(1);
    });

    it("skips for 3 s after a restore", () => {
      b.rig.run("restoredAt = Date.now() - 2900");
      expect(skippedWhy()).toBe("restoring");
    });

    it("follows again once the restore has settled", () => {
      b.rig.run("restoredAt = Date.now() - 3000");
      echo();
      settle();

      expect(b.requests).toHaveLength(1);
    });

    it("skips while a restore is still being checked", () => {
      b.rig.run("restoreCheck = {}");
      expect(skippedWhy()).toBe("restore unconfirmed");
    });
  });
});
