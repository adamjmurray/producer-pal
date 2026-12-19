// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Unmapping a slot that has automation says the automation is now inactive.

import { beforeEach, describe, expect, it } from "vitest";
import { bakedRig, type BakedRig } from "../baked/baked-rig.ts";
import { sentTo } from "../wrapper-test-helpers.ts";

const ROUTE = "/plugin-host/slot-automation";
const INACTIVE = "Automation inactive";

describe("wrapper unmap warning", () => {
  let b: BakedRig;

  // Slot 3 drives plug-in param 2; its dial is Live param 3 and holds 0.4.
  beforeEach(() => {
    b = bakedRig(null);
    b.live.params = ["Device On", "Slot 001", "Slot 002", "Slot 003"];
    b.rig.dials.slotdial3 = 0.4;
    // Saving a mapping needs a Dict that takes a value, and a vstslots box.
    b.rig.run(
      "Dict = class { name = 'slots'; parse() {} set() {} get() { return null; } }",
    );
    const patcher = b.rig.run("patcher") as {
      getnamed: (name: string) => unknown;
    };
    const { getnamed } = patcher;

    patcher.getnamed = (name: string): unknown =>
      name === "vstslots" ? { message: () => {} } : getnamed(name);
    // The plug-in answers a read of param 1, for a remap.
    b.plugin[1] = { value: 0.3, display: "30 %" };
    b.rig.run('state.names = ["Cutoff", "Res", "Drive"]; slotsReady = true');
    b.rig.run(
      'slotCache = { at: Date.now(), map: { "3": { index: 2, name: "Res", file: "Plug" } } }',
    );
    b.rig.run("routeSlots(slotCache.map); mapmode(1); knobclick(3)");
  });

  const unmap = (): void => {
    b.rig.run("knobunmap(3)");
  };

  const nameShown = (): unknown => sentTo(b.rig, "knobname3").at(-1)?.[1];
  const helpShown = (): unknown =>
    sentTo(b.rig, "knobhelp3").at(-1)?.[1] as string;

  describe("with arrangement automation", () => {
    beforeEach(() => {
      b.live.automation[3] = 1;
      unmap();
    });

    it("says so on the slot's name line and in its Info View text", () => {
      expect(nameShown()).toBe(INACTIVE);
      expect(helpShown()).toMatch(/automation does nothing until/);
    });

    it("doesn't ask the remote script", () => {
      expect(b.requests).toHaveLength(0);
    });

    it("keeps saying so once the slot is disarmed", () => {
      b.rig.run("knobclick(3)");

      expect(b.rig.run("armed")).toBeNull();
      expect(nameShown()).toBe(INACTIVE);
    });

    it("stops once the slot is mapped again", () => {
      b.rig.run("mapSlot({ slot: 3, index: 1 })");

      expect(b.rig.run("inactiveSlots.size")).toBe(0);
    });
  });

  describe("asking the remote script about Session clips", () => {
    beforeEach(unmap);

    it("asks for the slot's dial, with what the dial holds to check against", () => {
      expect(b.requests).toHaveLength(1);
      expect(b.requests[0]?.url).toBe(`http://127.0.0.1:3349${ROUTE}`);
      expect(b.requests[0]?.body).toStrictEqual({
        device_path: b.live.devicePath,
        parameter_index: 3,
        expect: [[3, 0.4]],
      });
      expect(nameShown()).toBe("Move a control");
    });

    it("says so when a Session clip has an envelope for it", () => {
      b.requests[0]?.answer(200, '{"session_clips": 2}');

      expect(nameShown()).toBe(INACTIVE);
    });

    it("says nothing when no clip has one", () => {
      b.requests[0]?.answer(200, '{"session_clips": 0}');

      expect(b.rig.run("inactiveSlots.size")).toBe(0);
    });

    it("says nothing when the slot was mapped again before the answer", () => {
      b.rig.run("mapSlot({ slot: 3, index: 1 })");
      b.requests[0]?.answer(200, '{"session_clips": 1}');

      expect(b.rig.run("inactiveSlots.size")).toBe(0);
    });

    it("says nothing when no script answers", () => {
      for (const port of [3349, 3351, 3352, 3353, 3354, 3355, 3356, 3357]) {
        b.requests.find((r) => r.port === port)?.answer(404);
      }

      b.requests.at(-1)?.answer(404);

      expect(b.requests).toHaveLength(9);
      expect(b.rig.run("inactiveSlots.size")).toBe(0);
    });
  });

  it("doesn't ask when the slot had nothing mapped", () => {
    b.rig.run("unmapSlot({ slot: 3 })");
    b.rig.run("slotCache = { at: Date.now(), map: {} }");
    unmap();

    expect(b.requests).toHaveLength(0);
  });
});
