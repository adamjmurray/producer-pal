// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// The slot mapping after a reload that finds the plug-in by its path, under
// another file name than the one the slots were mapped with.

import { describe, expect, it } from "vitest";
import { loadWrapper, type Rig } from "../wrapper-test-helpers.ts";

const SERUM = {
  plugin: "Serum 2",
  /** What `plug <path> <id>` and a bare `plug <path>` load */
  withId: "Serum2.vst3 7",
  bare: "Serum2.vst3",
  name: {
    name: "Serum 2",
    file: "Serum 2",
    format: "VST3",
    path: "/VST3/Serum2.vst3",
    sub: "Serum 2",
  } as Record<string, unknown>,
};

const DIVA = {
  plugin: "Diva",
  withId: null,
  bare: "Diva(x64).vst3",
  name: {
    name: "Diva",
    file: "Diva",
    format: "VST3",
    path: "C:/VST3/Diva(x64).vst3",
  } as Record<string, unknown>,
};

type Shape = Omit<typeof SERUM, "withId"> & { withId: string | null };
type Slots = Record<string, { index: number; name: string; file: string }>;

interface SlotRig {
  rig: Rig;
  /** The mapping in vstslots */
  stored: () => Slots;
  /** Runs code and passes its result through JSON, as a reply goes */
  json: (code: string) => unknown;
  /** Loads the plug-in again as a Set reload does */
  reload: () => void;
}

const stateOfPlugin = (id: number): string =>
  JSON.stringify({ snapshot: { pluginsaveduniqueid: id, blob: "b" } });

/**
 * A reopened Set whose slots 1 and 2 were mapped, with nothing loaded yet. Max
 * no longer knows the plug-in by name.
 * @param shape - The plug-in and how it reads once loaded by path
 * @param loadedId - The plug-in id the loaded plug-in's state has (saved: 7)
 * @returns The rig
 */
function reopened(shape: Shape, loadedId = 7): SlotRig {
  let slots = JSON.stringify({
    "1": { index: 1, name: "Cutoff", file: shape.name.file },
    "2": { index: 2, name: "Res", file: shape.name.file },
  });
  let set = "";

  class Dict {
    name = "dict";
    set(_key: string, value: string): void {
      set = value;
    }
  }

  const rig = loadWrapper(
    null,
    (_outlet, message, ...args) => {
      if (message === "get") {
        rig.run(`pval(${String(args[0])}, 0.25, "25 %")`);
      } else if (message === "unplug") {
        rig.plug.current = null;
      } else if (message === "plug") {
        const loaded = args.length > 1 ? shape.withId : shape.bare;

        rig.plug.current = loaded ?? rig.plug.current;
      }
    },
    undefined,
    { Dict },
  );
  const patcher = rig.run("patcher") as { getnamed: (name: string) => unknown };
  const { getnamed } = patcher;

  patcher.getnamed = (name: string): unknown =>
    name === "vstslots"
      ? {
          getvalueof: () => ({ get: () => slots }),
          message: () => {
            slots = set;
          },
        }
      : getnamed(name);
  rig.nameParams("Cutoff", "Res", "Drive");
  rig.stored.state = stateOfPlugin(7);
  rig.mirror.state = stateOfPlugin(loadedId);
  rig.storedName.dict = shape.name;
  rig.run("slotsReady = true; restoreTried = true");

  return {
    rig,
    stored: () => JSON.parse(slots) as Slots,
    json: (code) => JSON.parse(rig.run(`JSON.stringify(${code})`) as string),
    reload: () => {
      rig.plug.current = null;
      rig.run("replugged = false; replugCheck.fn()");
    },
  };
}

const mapped = (json: SlotRig["json"]): string[] =>
  Object.keys(json("readSlots()") as object);

describe.each([
  ["by path and id", SERUM as Shape],
  ["by its bare path", DIVA as Shape],
])("wrapper slots after a reload %s", (_how, shape) => {
  it("still drive the plug-in", () => {
    const { rig, json, reload } = reopened(shape);

    // Read while nothing is loaded, just before.
    expect(mapped(json)).toStrictEqual([]);
    reload();

    expect(mapped(json)).toStrictEqual(["1", "2"]);
    expect(rig.prepends.slice(-2)).toStrictEqual([
      ["slotprep1", "set", 1],
      ["slotprep2", "set", 2],
    ]);
  });

  it("are kept by a map and an unmap", () => {
    const { json, stored, reload } = reopened(shape);

    reload();
    json('mapSlot({ slot: 3, name: "Drive" })');

    expect(Object.keys(stored())).toStrictEqual(["1", "2", "3"]);

    json("unmapSlot({ slot: 1 })");

    expect(Object.keys(stored())).toStrictEqual(["2", "3"]);
  });

  it("all fit again once Max knows the plug-in by name", () => {
    const { rig, json, reload } = reopened(shape);

    reload();
    json('mapSlot({ slot: 3, name: "Drive" })');
    rig.plug.current = `C74_VST3:/${shape.plugin} 7`;
    rig.run("slotCache = null");

    expect(mapped(json)).toStrictEqual(["1", "2", "3"]);
  });

  it("don't pass to another plug-in loaded after it", () => {
    const { rig, json, stored, reload } = reopened(shape);

    reload();
    rig.plug.current = "C74_VST3:/Hive 9";
    rig.run("slotCache = null");

    expect(mapped(json)).toStrictEqual([]);

    json('mapSlot({ slot: 3, name: "Drive" })');

    expect(stored()).toStrictEqual({
      "3": { index: 3, name: "Drive", file: "Hive" },
    });
  });
});

describe("wrapper slots after a reload that may have loaded another plug-in", () => {
  it.each([
    // The id loads nothing, so the file's first plug-in loads.
    ["a shared file's first plug-in", { ...SERUM, withId: null }, 7, "Serum2"],
    ["a plug-in with another id", DIVA as Shape, 8, "Diva(x64)"],
  ])(
    "aren't used on %s, but stay stored through a map",
    (_what, shape, loadedId, file) => {
      const { json, stored, reload } = reopened(shape, loadedId);

      reload();
      expect(mapped(json)).toStrictEqual([]);

      json('mapSlot({ slot: 3, name: "Drive" })');

      expect(mapped(json)).toStrictEqual(["3"]);
      expect(stored()).toStrictEqual({
        "1": { index: 1, name: "Cutoff", file: shape.name.file },
        "2": { index: 2, name: "Res", file: shape.name.file },
        "3": { index: 3, name: "Drive", file },
      });
    },
  );

  it("lose only the slot a map takes over", () => {
    const { json, stored, reload } = reopened(DIVA as Shape, 8);

    reload();
    json('mapSlot({ slot: 1, name: "Drive" })');

    expect(stored()).toStrictEqual({
      "1": { index: 3, name: "Drive", file: "Diva(x64)" },
      "2": { index: 2, name: "Res", file: "Diva" },
    });
  });

  // First loaded by path, so the slots were saved under the name it reads as.
  it.each([
    ["a plug-in with another id", DIVA as Shape, 8, "Diva(x64)"],
    ["a shared file's first plug-in", { ...SERUM, withId: null }, 7, "Serum2"],
  ])(
    "stay unmapped once unmapped, on %s of the same file name",
    (_what, shape, loadedId, file) => {
      const named = { ...shape, name: { ...shape.name, file } };
      const { rig, json, stored, reload } = reopened(named, loadedId);

      reload();
      expect(json("unmapSlot({ slot: 1 })")).toStrictEqual({
        slot: 1,
        unmapped: true,
      });
      rig.run("slotCache = null");

      expect(mapped(json)).toStrictEqual(["2"]);
      expect(Object.keys(stored())).toStrictEqual(["2"]);
    },
  );

  it("go with the next map once a load replaces the plug-in", () => {
    const { rig, json, stored, reload } = reopened(DIVA as Shape, 8);

    reload();
    rig.run("nameDevice = () => {}");
    json(
      'load({ format: "VST3", file: "Diva(x64)", path: "C:/VST3/Diva(x64).vst3" })',
    );
    json('mapSlot({ slot: 3, name: "Drive" })');

    expect(rig.plug.current).toBe(DIVA.bare);
    expect(Object.keys(stored())).toStrictEqual(["3"]);
  });

  it("are used when the plug-in reports no id", () => {
    const { json, reload } = reopened(DIVA as Shape, 0);

    reload();

    expect(mapped(json)).toStrictEqual(["1", "2"]);
  });
});
