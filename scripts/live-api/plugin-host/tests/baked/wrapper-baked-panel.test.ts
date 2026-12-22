// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A generated device's panel: knobs named for the plug-in's params, value text
// under each, and a page menu.

import { beforeEach, describe, expect, it } from "vitest";
import { bakedRig, type BakedRig } from "./baked-rig.ts";

describe("wrapper generated device panel", () => {
  let b: BakedRig;

  const show = (): void => {
    b.rig.run("showKnobs(readSlots())");
  };

  // The panel as the wrapper last drew it, so a test sees only what's new.
  const redraw = (): void => {
    b.rig.run("knobsShown = null");
    b.rig.sent.length = 0;
    show();
  };

  beforeEach(() => {
    b = bakedRig();
    b.plugin[10] = { value: 0.25, display: "1.2 kHz" };
    b.plugin[11] = { value: 0.5, display: "50 %" };
    b.plugin[12] = { value: 0.75, display: "3 ms" };
    redraw();
  });

  describe("pages", () => {
    it("shows the first page: a knob per slot on it, named for the param", () => {
      expect(b.sentTo("knoblabel1")).toStrictEqual([["set", "Cut"]]);
      expect(b.sentTo("knoblabel2")).toStrictEqual([["set", "Reso"]]);
      expect(b.sentTo("knob1")).toContainEqual(["set", 0.25]);
      expect(b.sentTo("knob2")).toContainEqual(["set", 0.5]);
      expect(b.sentTo("knob1")).toContainEqual(["active", 1]);
    });

    it("shows the next page when the menu changes", () => {
      b.rig.sent.length = 0;
      b.rig.run("knobpage(1)");

      expect(b.sentTo("knoblabel1")).toStrictEqual([["set", "Atk"]]);
      expect(b.sentTo("knobname1").at(-1)).toStrictEqual(["set", "3 ms"]);
      expect(b.sentTo("knob1")).toContainEqual(["set", 0.75]);
    });

    it("goes back to the first page", () => {
      b.rig.run("knobpage(1)");
      b.rig.sent.length = 0;
      b.rig.run("knobpage(0)");

      expect(b.sentTo("knoblabel1")).toStrictEqual([["set", "Cut"]]);
    });

    it("takes a page that doesn't exist as the first", () => {
      b.rig.run("knobpage('x')");

      expect(b.rig.run("knobPage")).toBe(0);
    });

    it("drives the slot the knob shows, on the page it's on", () => {
      b.rig.run("knobpage(1)");
      b.rig.run("knob(1, 0.6)");

      expect(b.sentTo("slotdial3")).toStrictEqual([[0.6]]);
      expect(b.sentTo("slotdial1")).toStrictEqual([]);
    });
  });

  describe("hidden knobs", () => {
    it("shows every knob a full page has", () => {
      expect(b.rig.hidden.knob1).toBe(false);
      expect(b.rig.hidden.knob2).toBe(false);
    });

    it("hides the knobs a short page has no slot for", () => {
      b.rig.run("knobpage(1)");

      expect(b.rig.hidden.knob1).toBe(false);

      for (let i = 2; i <= 16; i++) {
        expect(b.rig.hidden[`knob${i}`]).toBe(true);
      }
    });

    it("shows them again on a longer page", () => {
      b.rig.run("knobpage(1)");
      b.rig.run("knobpage(0)");

      expect(b.rig.hidden.knob2).toBe(false);
      expect(b.rig.hidden.knob16).toBe(true);
    });

    it("hides nothing in a plug-in host device", () => {
      const host = bakedRig(null);

      host.rig.run('showKnobs({ "1": { index: 10, name: "Cutoff" } })');

      // Only the armed borders and unmap buttons, which show in map mode.
      expect(
        Object.keys(host.rig.hidden).filter(
          (box) => !/^knob(arm|unmap)/.test(box),
        ),
      ).toStrictEqual([]);
    });
  });

  describe("value text", () => {
    it("shows each knob's value text under it", () => {
      // Reading the param echoes its text too, so it is set twice.
      expect(b.sentTo("knobname1").at(-1)).toStrictEqual(["set", "1.2 kHz"]);
      expect(b.sentTo("knobname2").at(-1)).toStrictEqual(["set", "50 %"]);
    });

    it("shows nothing under a knob when the plug-in doesn't answer", () => {
      delete b.plugin[10];
      redraw();

      expect(b.sentTo("knobname1").at(-1)).toStrictEqual(["set", ""]);
    });

    it("follows the plug-in's value text as it changes", () => {
      b.rig.sent.length = 0;
      b.rig.run('pval(10, 0.3, "1.5 kHz")');

      expect(b.sentTo("knobname1")).toStrictEqual([["set", "1.5 kHz"]]);
      expect(b.sentTo("knob1")).toStrictEqual([["set", 0.3]]);
    });

    it("keeps the text up to date while the knob is being dragged", () => {
      b.rig.run("knob(1, 0.6)");
      b.rig.sent.length = 0;
      b.rig.run('pval(10, 0.55, "1.4 kHz")');

      expect(b.sentTo("knobname1")).toStrictEqual([["set", "1.4 kHz"]]);
      // The knob stays under the mouse.
      expect(b.sentTo("knob1")).toStrictEqual([]);
    });

    it("cuts text that is longer than a line", () => {
      b.rig.sent.length = 0;
      b.rig.run('pval(10, 0.3, "Sawtooth Wave 2")');

      expect(b.sentTo("knobname1")).toStrictEqual([["set", "Sawtooth…"]]);
    });
  });

  describe("one-line names", () => {
    const shortened = (rig: BakedRig, name: string): unknown =>
      rig.rig.run(`short(${JSON.stringify(name)})`);

    it.each([
      ["Cutoff", "Cutoff"],
      ["Filter Cutoff", "Filter Cutoff"],
      ["Resonance Amount", "Resonance…"],
      ["Oscillator 1 Wavetable", "Oscillator…"],
      ["Verylongwordwithoutspaces", "Verylongw…"],
      ["WWWWWWWWWW", "WWWWW…"],
      ["日本語", "日本語"],
    ])("cuts %j to %j", (name, cut) => {
      expect(shortened(b, name)).toBe(cut);
    });

    it("lets a name run to two lines in a plug-in host device", () => {
      const host = bakedRig(null);

      expect(shortened(host, "Resonance Amount")).toBe("Resonance Amount");
    });
  });
});
