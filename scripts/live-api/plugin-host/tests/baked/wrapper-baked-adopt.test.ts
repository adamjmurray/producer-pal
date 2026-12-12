// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A generated device loads its plug-in when it is fresh and pushes its dials
// when it is restored. Its slots are fixed.

import { beforeEach, describe, expect, it } from "vitest";
import { BAKED, bakedRig, type BakedRig } from "./baked-rig.ts";

describe("wrapper adopting a generated device", () => {
  let b: BakedRig;

  const plugInIs = (
    cutoff: number,
    resonance: number,
    attack: number,
  ): void => {
    b.plugin[10] = { value: cutoff, display: "a" };
    b.plugin[11] = { value: resonance, display: "b" };
    b.plugin[12] = { value: attack, display: "c" };
  };

  beforeEach(() => {
    b = bakedRig();
  });

  describe("a fresh device", () => {
    const loads: unknown[] = [];

    beforeEach(() => {
      loads.length = 0;
      b.rig.plug.current = null;
      // A stand-in for load(): the plug-in is there afterwards.
      (
        b.rig.run("(fn) => { load = fn; }") as (
          fn: (r: unknown) => void,
        ) => void
      )((request) => {
        loads.push(JSON.parse(JSON.stringify(request)));
        b.rig.plug.current = "C74_VST3:/Plug 7";
      });
    });

    it("loads the plug-in it was made for", () => {
      b.rig.run("adoptBaked()");

      expect(loads).toStrictEqual([BAKED.load]);
    });

    it("sets each dial that differs from the plug-in's param", () => {
      b.rig.dials.slotdial1 = 0.5;
      b.rig.dials.slotdial2 = 0.25;
      b.rig.dials.slotdial3 = 0;
      plugInIs(0.5, 0.75, 0.4);
      b.rig.run("adoptBaked()");

      expect(b.sentTo("slotdial1")).toStrictEqual([]);
      expect(b.sentTo("slotdial2")).toStrictEqual([["set", 0.75]]);
      expect(b.sentTo("slotdial3")).toStrictEqual([["set", 0.4]]);
      // Its own reads aren't edits.
      expect(b.rig.run("busy")).toBe(0);
      expect(b.rig.run("edited")).toBe(false);
    });

    it("leaves a dial alone when the plug-in doesn't answer for it", () => {
      b.rig.dials.slotdial1 = 0.5;
      b.rig.run("adoptBaked()");

      expect(
        b.rig.sent.filter(([name]) => String(name).startsWith("slotdial")),
      ).toStrictEqual([]);
    });

    it("doesn't load when the device was named but the plug-in is gone", () => {
      b.rig.storedName.dict = { file: "Plug" };
      b.rig.run("adoptBaked()");

      expect(loads).toStrictEqual([]);
    });

    it("loads on adoption, once the Set has loaded", () => {
      b.rig.run("adopted = false; adopting = false; adoptStored()");

      expect(loads).toHaveLength(1);
      expect(b.rig.run("adopted")).toBe(true);
    });
  });

  describe("a restored device", () => {
    it("doesn't load its plug-in again", () => {
      const loads: unknown[] = [];

      (
        b.rig.run("(fn) => { load = fn; }") as (
          fn: (r: unknown) => void,
        ) => void
      )((request) => loads.push(request));
      b.rig.run("adoptBaked()");

      expect(loads).toStrictEqual([]);
    });

    it("pushes its dials into the plug-in", () => {
      b.rig.dials.slotdial1 = 0.5;
      b.rig.dials.slotdial2 = 0.25;
      b.rig.dials.slotdial3 = 0.4;
      plugInIs(0.5, 0.75, 0.1);
      b.rig.run("adoptBaked()");

      const pushed = b.toPlugin.filter(([message]) => message !== "get");

      expect(pushed).toStrictEqual([
        [11, 0.25],
        [12, 0.4],
      ]);
    });
  });

  describe("pushing the dials", () => {
    const push = (): void => {
      b.rig.run("pushBakedDials()");
    };

    const pushes = (): unknown[][] =>
      b.toPlugin.filter(([message]) => message !== "get");

    beforeEach(() => {
      b.rig.dials.slotdial1 = 0.5;
      plugInIs(0.1, 0, 0);
    });

    it("sends the dials that differ, and takes them as slot writes", () => {
      push();

      expect(pushes()).toStrictEqual([[10, 0.5]]);
      expect(b.rig.run("slotWriteAt")).toBe(100000);
      // So undoRevert doesn't set the pushed param back to the restore's value.
      expect(b.rig.run("slotWroteAt.get(10)")).toBe(100000);
      expect(b.rig.run("busy")).toBe(0);
      expect(b.log().at(-1)).toMatch(/pushed 1 dials$/);
    });

    it("doesn't take a push of nothing as a slot write", () => {
      b.plugin[10] = { value: 0.5, display: "a" };
      push();

      expect(pushes()).toStrictEqual([]);
      expect(b.rig.run("slotWriteAt")).toBe(0);
      expect(b.log().at(-1)).toMatch(/pushed 0 dials$/);
    });

    it("leaves out a dial that isn't a number", () => {
      b.rig.dials.slotdial1 = Number.NaN;
      push();

      expect(pushes()).toStrictEqual([]);
    });

    it("waits until the device has adopted", () => {
      b.rig.run("adopted = false");
      push();

      expect(b.toPlugin).toStrictEqual([]);
    });

    it("waits while a restore is being checked", () => {
      b.rig.run("restoreCheck = {}");
      push();

      expect(b.toPlugin).toStrictEqual([]);
    });

    it("waits for the plug-in to load", () => {
      b.rig.plug.current = null;
      push();

      expect(b.toPlugin).toStrictEqual([]);
    });

    it("does nothing in a plug-in host device", () => {
      const host = bakedRig(null);

      host.rig.dials.slotdial1 = 0.5;
      host.rig.run("pushBakedDials()");

      expect(host.toPlugin).toStrictEqual([]);
    });
  });

  describe("fixed slots", () => {
    it("refuses to map a slot", () => {
      expect(() => b.rig.run("mapSlot({ slot: 1, index: 5 })")).toThrow(
        "this device's slots are fixed",
      );
      expect(() =>
        b.rig.run('handle({ op: "map", slot: 1, index: 5 })'),
      ).toThrow("this device's slots are fixed");
    });

    it("refuses to unmap a slot", () => {
      expect(() => b.rig.run("unmapSlot({ slot: 1 })")).toThrow(
        "this device's slots are fixed",
      );
      expect(() => b.rig.run('handle({ op: "unmap", slot: 1 })')).toThrow(
        "this device's slots are fixed",
      );
    });

    it("answers `slots` with debug info, not a slot list", () => {
      b.rig.run('slotsReady = true; pval(10, 0.8, "x")');

      const answer = JSON.parse(
        String(b.rig.run('JSON.stringify(handle({ op: "slots" }))')),
      ) as { debug: Record<string, unknown>; slots?: unknown };

      expect(answer.slots).toBeUndefined();
      expect(answer.debug).toStrictEqual({
        playing: false,
        restoredAgoMs: 100000,
        slotsReady: true,
        slotOfIndexSize: 3,
        paramIndexesSize: null,
        pending: 1,
        followChecks: 0,
        busy: 0,
        followLog: ["0 echoes start"],
      });
    });

    it("takes its slots from what was baked in, and names each dial for its param", () => {
      expect(
        JSON.parse(String(b.rig.run("JSON.stringify(readSlots())"))),
      ).toStrictEqual(BAKED.slots);
      expect(b.rig.run("dialName(2)")).toBe("Resonance");
      expect(b.rig.run("dialName(9)")).toBe("");
    });
  });
});
