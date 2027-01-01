// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// The slot mapping after a reload that finds the plug-in by its path, under
// another file name than the one the slots were mapped with.

import { describe, expect, it } from "vitest";
import { loadWrapper, type Rig } from "../wrapper-test-helpers.ts";

interface Shape {
  /** What `plug <path> <id>` loads (null: nothing) */
  withId: string | null;
  /** What a bare `plug <path>` loads */
  bare: string;
  /** What load() stored in vstname */
  name: Record<string, unknown>;
}

// A shared file's plug-in, loaded by its own name: no "sub" is stored.
const SERUM: Shape = {
  withId: "Serum2.vst3 7",
  bare: "Serum2.vst3",
  name: {
    name: "Serum 2",
    file: "Serum 2",
    format: "VST3",
    path: "/VST3/Serum2.vst3",
  },
};

// The same one, loaded by the file's other plug-in and a subname.
const SERUM_BY_SIBLING: Shape = {
  ...SERUM,
  name: { ...SERUM.name, file: "Serum 2 FX", sub: "Serum 2" },
};

// The same one, loaded by the file's name and a subname.
const SERUM_BY_FILE: Shape = {
  ...SERUM,
  name: { ...SERUM.name, file: "Serum2", sub: "Serum 2" },
};

const DIVA: Shape = {
  withId: null,
  bare: "Diva(x64).vst3",
  name: {
    name: "Diva",
    file: "Diva",
    format: "VST3",
    path: "C:/VST3/Diva(x64).vst3",
  },
};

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
  ["by path and id", SERUM],
  ["by path and id, first loaded by a sibling", SERUM_BY_SIBLING],
  ["by path and id, first loaded by file and subname", SERUM_BY_FILE],
  [
    "by path and id, alone in its file",
    { ...DIVA, withId: "Diva(x64).vst3 7" },
  ],
  ["by its bare path", DIVA],
])("wrapper slots after a reload %s", (_how, shape) => {
  it("still drive the plug-in", () => {
    const { rig, json, reload } = reopened(shape);

    // Read while nothing is loaded, just before.
    expect(mapped(json)).toStrictEqual([]);
    reload();

    expect(rig.plug.current).toBe(shape.withId ?? shape.bare);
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
    rig.plug.current = `C74_VST3:/${String(shape.name.file)} 7`;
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
    ["a shared file's first plug-in", { ...SERUM, withId: null }, 8, "Serum2"],
    [
      "a shared file's first plug-in, with a subname stored",
      { ...SERUM_BY_SIBLING, withId: null },
      7,
      "Serum2",
    ],
    ["a plug-in with another id", DIVA, 8, "Diva(x64)"],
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
    const { json, stored, reload } = reopened(DIVA, 8);

    reload();
    json('mapSlot({ slot: 1, name: "Drive" })');

    expect(stored()).toStrictEqual({
      "1": { index: 3, name: "Drive", file: "Diva(x64)" },
      "2": { index: 2, name: "Res", file: "Diva" },
    });
  });

  // First loaded by path, so the slots were saved under the name it reads as.
  it.each([
    ["a plug-in with another id", DIVA, 8, "Diva(x64)"],
    [
      "a shared file's first plug-in",
      { ...SERUM_BY_FILE, withId: null },
      7,
      "Serum2",
    ],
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
    const { rig, json, stored, reload } = reopened(DIVA, 8);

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
    const { json, reload } = reopened(DIVA, 0);

    reload();

    expect(mapped(json)).toStrictEqual(["1", "2"]);
  });
});
