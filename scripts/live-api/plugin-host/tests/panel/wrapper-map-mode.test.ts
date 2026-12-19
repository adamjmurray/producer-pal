// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  type Rig,
  SAVED,
  loadWrapper,
  sentTo,
} from "../wrapper-test-helpers.ts";

// Slot 3 drives param 2.
const MAP = '{ "3": { index: 2, name: "Res", file: "Plug" } }';

interface MapRig extends Rig {
  /** Each mapping saved to vstslots */
  saved: Record<string, { index: number; name: string }>[];
  /** Runs the pick a plug-in change scheduled, as the next tick does */
  tick: () => void;
}

// A wrapper in map mode, whose plug-in has three params and answers reads.
function mapping(baked?: unknown): MapRig {
  const saved: MapRig["saved"] = [];
  let json = "";

  class Dict {
    name = "dict";
    parse(): void {}
    set(_key: string, value: string): void {
      json = value;
    }
  }

  const rig = loadWrapper(
    "Plug",
    (_outlet, message, index) => {
      if (message === "get") {
        rig.run(`pval(${String(index)}, 0.25, "25 %")`);
      }
    },
    baked,
    { Dict },
  );
  const patcher = rig.run("patcher") as {
    getnamed: (name: string) => unknown;
  };
  const { getnamed } = patcher;

  patcher.getnamed = (name: string): unknown =>
    name === "vstslots"
      ? { message: () => saved.push(JSON.parse(json) as MapRig["saved"][0]) }
      : getnamed(name);
  rig.run('state.names = ["Cutoff", "Res", "Drive"]; slotsReady = true');
  rig.run(`slotCache = { at: Date.now(), map: ${MAP} }`);
  rig.run("routeSlots(slotCache.map)");
  rig.run("mapmode(1)");

  return {
    ...rig,
    saved,
    tick: () => (rig.run("pickTask") as { fn?: () => void }).fn?.(),
  };
}

describe("wrapper map mode", () => {
  it("makes every knob ignore the mouse, so its cell gets the clicks", () => {
    const rig = mapping();

    expect(sentTo(rig, "knob3")).toContainEqual(["ignoreclick", 1]);
    expect(sentTo(rig, "knob3")).toContainEqual(["active", 1]);

    rig.sent.length = 0;
    rig.run("mapmode(0)");
    expect(sentTo(rig, "knob3")).toContainEqual(["ignoreclick", 0]);
    expect(sentTo(rig, "knob1")).toContainEqual(["ignoreclick", 1]);
  });

  it("arms the clicked knob's slot, with a border and a prompt", () => {
    const rig = mapping();

    rig.run("knobpage(1)");
    rig.run("knobclick(2)");

    expect(rig.run("armed")).toBe(18);
    expect(sentTo(rig, "knobname2").at(-1)).toStrictEqual([
      "set",
      "Move a control",
    ]);
    expect(rig.hidden.knobarm2).toBe(false);
    expect(rig.hidden.knobarm1).toBe(true);

    // Another knob takes over.
    rig.run("knobclick(1)");
    expect(rig.run("armed")).toBe(17);
    expect(rig.hidden.knobarm2).toBe(true);
    expect(sentTo(rig, "knobname2").at(-1)).toStrictEqual(["set", "—"]);
  });

  it("ignores clicks outside map mode", () => {
    const rig = mapping();

    rig.run("mapmode(0)");
    rig.run("knobclick(1)");

    expect(rig.run("armed")).toBeNull();
  });

  it("maps the armed slot to the first control moved in the window", () => {
    const rig = mapping();

    rig.run("knobclick(1)");
    rig.run('pval(1, 0.6, "60 %")');
    rig.run('pval(3, 0.1, "10 %")');
    // Mapped a tick later, once vst~ is done reporting the change.
    expect(rig.saved).toHaveLength(0);
    rig.tick();

    expect(rig.saved).toHaveLength(1);
    expect(rig.saved[0]?.["1"]).toStrictEqual({
      index: 1,
      name: "Cutoff",
      file: "Plug",
    });
    expect(rig.saved[0]?.["3"]?.index).toBe(2);
    // The dial takes the param's value, without sending it.
    expect(sentTo(rig, "slotdial1")).toStrictEqual([["set", 0.25]]);
    expect(sentTo(rig, "knobname1").at(-1)).toStrictEqual(["set", "Cutoff"]);
    // The slot stays armed, and the rest of the gesture maps nothing: neither
    // the second param the control moved, nor more of the drag.
    expect(rig.run("armed")).toBe(1);
    expect(rig.hidden.knobarm1).toBe(false);
    rig.run('pval(1, 0.7, "70 %")');
    rig.run('pval(3, 0.2, "20 %")');
    rig.tick();
    expect(rig.saved).toHaveLength(1);
    // The window change is still an edit to save; the mapping's read isn't.
    expect(rig.run("edited")).toBe(true);
    expect(rig.run("busy")).toBe(0);
  });

  it("maps the slot to another control moved in a new gesture", () => {
    const rig = mapping();

    rig.run("knobclick(1)");
    rig.run('pval(1, 0.6, "60 %")');
    rig.tick();
    // The window has been quiet for a while.
    rig.run("windowChangeAt = Date.now() - GESTURE_GAP_MS - 1");
    rig.run('pval(3, 0.2, "20 %")');
    rig.tick();

    expect(rig.saved).toHaveLength(2);
    expect(rig.saved[1]?.["1"]?.name).toBe("Drive");
    expect(sentTo(rig, "knobname1").at(-1)).toStrictEqual(["set", "Drive"]);
    expect(rig.run("armed")).toBe(1);

    // A gesture that starts on a mapped param maps nothing, whatever else the
    // control moves.
    rig.run("windowChangeAt = 0");
    rig.run('pval(2, 0.2, "20 %")');
    rig.run('pval(1, 0.2, "20 %")');
    rig.tick();
    expect(rig.saved).toHaveLength(2);

    // Arming another knob ends it.
    rig.run("knobclick(2)");
    expect(rig.run("armed")).toBe(2);
    expect(rig.hidden.knobarm1).toBe(true);
  });

  it("stays armed through changes that aren't the user's pick", () => {
    const rig = mapping();

    rig.run("knobclick(1)");
    // Live is playing: the plug-in may be moving params itself.
    rig.run("playing = true");
    rig.run('pval(1, 0.6, "60 %")');
    rig.run("playing = false");
    // A param a slot already drives.
    rig.run("windowChangeAt = 0");
    rig.run('pval(2, 0.6, "60 %")');
    // This script's own write, echoed back.
    rig.run("windowChangeAt = 0");
    rig.run("busy++");
    rig.run('pval(1, 0.6, "60 %")');
    rig.run("busy--");
    rig.tick();

    expect(rig.saved).toHaveLength(0);
    expect(rig.run("armed")).toBe(1);
  });

  it("stays armed through MIDI landing on the stand-in params", () => {
    const rig = mapping();

    rig.run(
      'state.names = ["Cutoff", ...Array.from({ length: 128 }, (_, i) => `MIDI CC ${i}`)]',
    );
    rig.run("knobclick(1)");
    rig.run('pval(5, 0.6, "60 %")');
    rig.tick();

    expect(rig.saved).toHaveLength(0);
    expect(rig.run("armed")).toBe(1);
  });

  it("disarms on a second click, and keeps the mapping", () => {
    const rig = mapping();

    rig.run("knobclick(3)");
    rig.run("knobclick(3)");

    expect(rig.saved).toHaveLength(0);
    expect(rig.run("armed")).toBeNull();
    expect(rig.hidden.knobarm3).toBe(true);
    expect(rig.hidden.knobunmap3).toBe(true);
  });

  it("shows the unmap button on an armed, mapped knob only", () => {
    const rig = mapping();

    rig.run("knobclick(1)");
    expect(rig.hidden.knobunmap1).toBe(true);

    rig.run("knobclick(3)");
    expect(rig.hidden.knobunmap3).toBe(false);
    expect(rig.hidden.knobunmapx3).toBe(false);
  });

  it("unmaps the armed slot from its unmap button, and keeps it armed", () => {
    const rig = mapping();

    rig.run("knobclick(3)");
    rig.run("knobunmap(3)");

    expect(rig.saved).toStrictEqual([{}]);
    expect(rig.run("armed")).toBe(3);
    expect(rig.hidden.knobunmap3).toBe(true);
    expect(sentTo(rig, "knobname3").at(-1)).toStrictEqual([
      "set",
      "Move a control",
    ]);
  });

  it("ignores the unmap button of a knob that isn't armed", () => {
    const rig = mapping();

    rig.run("knobunmap(3)");
    rig.run("knobclick(1)");
    rig.run("knobunmap(3)");
    rig.run("mapmode(0)");
    rig.run("knobunmap(3)");

    expect(rig.saved).toHaveLength(0);
  });

  it("disarms on a page change, since the border is then off screen", () => {
    const rig = mapping();

    rig.run("knobclick(1)");
    // The page already shown keeps it armed.
    rig.run("knobpage(0)");
    expect(rig.run("armed")).toBe(1);

    rig.run("knobpage(1)");
    rig.run("windowChangeAt = 0");
    rig.run('pval(1, 0.6, "60 %")');
    rig.tick();

    expect(rig.run("armed")).toBeNull();
    expect(rig.saved).toHaveLength(0);
    rig.run("knobpage(0)");
    expect(rig.hidden.knobarm1).toBe(true);
  });

  it("doesn't map the armed slot to a param a restore reads", () => {
    const rig = mapping();

    rig.stored.state = SAVED;
    rig.run("makeRestorer()");
    rig.run("knobclick(1)");
    // A read's answer would start a gesture.
    rig.run("windowChangeAt = 0");
    rig.run("restoreStored()");
    rig.tick();

    expect(rig.restored).toHaveLength(1);
    expect(rig.saved).toHaveLength(0);
    expect(rig.run("armed")).toBe(1);
  });

  it("has no map mode in a generated device, whose slots are fixed", () => {
    const rig = mapping({ load: {}, slots: {}, pages: [] });

    expect(rig.run("mapMode")).toBe(false);
  });

  it("disarms when map mode is turned off", () => {
    const rig = mapping();

    rig.run("knobclick(1)");
    rig.run("mapmode(0)");
    rig.run('pval(1, 0.6, "60 %")');
    rig.tick();

    expect(rig.run("armed")).toBeNull();
    expect(rig.hidden.knobarm1).toBe(true);
    expect(rig.saved).toHaveLength(0);
  });

  describe("a pick queued before the slot is disarmed", () => {
    // The pick waits for the next tick, so a disarm in between must win.
    function queued(): MapRig {
      const rig = mapping();

      rig.run("knobclick(1)");
      rig.run('pval(3, 0.6, "60 %")');

      return rig;
    }

    it("is dropped on a second click on the armed knob", () => {
      const rig = queued();

      rig.run("knobclick(1)");
      rig.tick();

      expect(rig.saved).toHaveLength(0);
      expect(rig.run("armed")).toBeNull();
    });

    it("is dropped when another knob is armed", () => {
      const rig = queued();

      rig.run("knobclick(2)");
      rig.tick();

      expect(rig.saved).toHaveLength(0);
      expect(rig.run("armed")).toBe(2);
    });

    it("is dropped on a page change", () => {
      const rig = queued();

      rig.run("knobpage(1)");
      rig.tick();

      expect(rig.saved).toHaveLength(0);
      expect(rig.run("armed")).toBeNull();
    });

    it("is dropped when map mode is turned off", () => {
      const rig = queued();

      rig.run("mapmode(0)");
      rig.tick();

      expect(rig.saved).toHaveLength(0);
      expect(rig.run("armed")).toBeNull();
    });

    it("still maps when nothing disarmed the slot", () => {
      const rig = queued();

      rig.tick();

      expect(rig.saved).toHaveLength(1);
      expect(rig.saved[0]?.["1"]?.name).toBe("Drive");
    });
  });

  it("says so in the Max console when the mapping fails", () => {
    const rig = mapping();

    rig.run("knobclick(1)");
    rig.run('pval(1, 0.6, "60 %")');
    rig.plug.current = null;
    rig.tick();

    expect(rig.posts.join("")).toContain("could not map slot 1");
    expect(rig.saved).toHaveLength(0);
    expect(rig.run("busy")).toBe(0);

    rig.plug.current = "Plug";
    rig.run("knobclick(3)");
    rig.plug.current = null;
    rig.run("knobunmap(3)");
    expect(rig.posts.join("")).toContain("could not unmap slot 3");
  });
});
