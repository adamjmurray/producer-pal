// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { loadWrapper } from "../wrapper-test-helpers.ts";

interface Param {
  name: string;
  automation: number;
}

interface Device {
  params: Param[];
  /** getcount() calls, and get() calls (a read each) */
  counts: { getcount: number; get: number };
}

const slotName = (n: number): string => `Slot ${String(n).padStart(3, "0")}`;

/**
 * Device On, then the 128 slots, as Live lists them.
 * @param automation - Automation state by slot number (default 0)
 * @returns The device's parameters
 */
function paramList(automation: Record<number, number> = {}): Param[] {
  return [
    { name: "Device On", automation: 0 },
    ...Array.from({ length: 128 }, (_, i) => ({
      name: slotName(i + 1),
      automation: automation[i + 1] ?? 0,
    })),
  ];
}

/**
 * A wrapper on a LiveAPI that lists `device.params` and counts reads.
 * @param device - The device the LiveAPI reads
 * @returns The rig
 */
function rigWith(device: Device): ReturnType<typeof loadWrapper> {
  class FakeLiveApi {
    id = "1";
    path = "";
    private param?: Param;
    constructor(path?: unknown) {
      this.goto(String(path));
    }

    goto(path: string): void {
      const at = /^this_device parameters (\d+)$/.exec(path)?.[1];

      this.path = path;
      this.param = at == null ? undefined : device.params[Number(at)];
      this.id = at != null && this.param == null ? "0" : "1";
    }

    getcount = (): number => {
      device.counts.getcount++;

      return device.params.length;
    };

    get = (property: string): unknown[] => {
      device.counts.get++;

      if (property === "name") {
        return [this.param?.name ?? "this_device"];
      }

      return [this.param?.automation ?? 0];
    };
  }

  return loadWrapper("Plug", () => {}, undefined, { LiveAPI: FakeLiveApi });
}

function newDevice(automation: Record<number, number> = {}): Device {
  return {
    params: paramList(automation),
    counts: { getcount: 0, get: 0 },
  };
}

describe("wrapper dialHasAutomation", () => {
  it("answers whether the slot's dial has automation", () => {
    const rig = rigWith(newDevice({ 3: 1, 4: 2 }));

    expect(rig.run("dialHasAutomation(3)")).toBe(true);
    expect(rig.run("dialHasAutomation(4)")).toBe(true);
    expect(rig.run("dialHasAutomation(5)")).toBe(false);
  });

  it("answers false when the device has no such dial", () => {
    const device = newDevice({ 3: 1 });

    device.params.splice(5, 1); // Slot 005
    const rig = rigWith(device);

    expect(rig.run("dialHasAutomation(5)")).toBe(false);
    expect(rig.run("dialHasAutomation(3)")).toBe(true);
    expect(() => rig.run("withDial(5, () => {})")).toThrow(
      "no parameter Slot 005",
    );
  });

  it("scans the params once, then reads a constant few per call", () => {
    const device = newDevice({ 128: 1 });
    const rig = rigWith(device);

    expect(rig.run("dialHasAutomation(128)")).toBe(true);

    // One scan: the count, then a name read for each param.
    expect(device.counts.getcount).toBe(1);
    expect(device.counts.get).toBeGreaterThanOrEqual(129);

    const scan = { ...device.counts };

    for (const n of [1, 2, 64, 127, 128]) {
      rig.run(`dialHasAutomation(${n})`);
    }

    expect(device.counts.getcount).toBe(scan.getcount);
    // The dial's name check and automation state: two reads a call.
    expect(device.counts.get - scan.get).toBe(5 * 2);
  });

  it("keeps only param indexes, not Live objects", () => {
    const rig = rigWith(newDevice());

    rig.run("dialHasAutomation(7)");

    expect(rig.run("[...paramIndexes.values()].every(Number.isInteger)")).toBe(
      true,
    );
    expect(rig.run("paramIndexes.size")).toBe(129);
  });

  it("rebuilds a stale cache and still answers for the right dial", () => {
    const device = newDevice({ 2: 1 });
    const rig = rigWith(device);

    expect(rig.run("dialHasAutomation(2)")).toBe(true);

    // The list shifts: the cached index of Slot 002 now holds Slot 001, and
    // the one after it, Slot 002's, moved on.
    device.params.splice(1, 0, { name: "New", automation: 1 });
    device.counts.getcount = 0;

    expect(rig.run("dialHasAutomation(2)")).toBe(true);
    expect(device.counts.getcount).toBe(1);
    expect(rig.run("dialHasAutomation(1)")).toBe(false);
    expect(device.counts.getcount).toBe(1);
  });
});
