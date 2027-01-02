// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import { loadWrapper, type Rig } from "../wrapper-test-helpers.ts";

const PATH = "C:/VST3/Serum2.vst3";
const BY_NAME = "Serum 2 FX.vst3info";
const BY_PATH = "Serum2.vst3";

const snapshot = (name: string, id: number, blob: string): string =>
  JSON.stringify({
    origin: name,
    snapshot: { pluginname: name, pluginsaveduniqueid: id, blob },
  });

describe("wrapper restore after a Set reload", () => {
  let rig: Rig;
  let sent: unknown[][];
  /** What `plug <path> <id>` and a bare `plug <path>` load */
  let loads: { withId: string | null; bare: string | null };

  beforeEach(() => {
    sent = [];
    loads = { withId: `${BY_PATH} 7`, bare: BY_PATH };
    rig = loadWrapper(null, (...args) => {
      sent.push(args);

      if (args[1] !== "plug") {
        return;
      }

      const loaded = args.length > 3 ? loads.withId : loads.bare;

      if (loaded != null) {
        rig.plug.current = loaded;
      }
    });
    // Saved from a load by name; Max's record of that name has since changed.
    rig.stored.state = snapshot(BY_NAME, 7, "saved");
    rig.storedName.dict = {
      name: "Serum 2",
      file: "Serum 2 FX",
      format: "VST3",
      path: PATH,
      sub: "Serum 2",
    };
    rig.run("loadbang()");
  });

  const plugs = (): unknown[][] =>
    sent.filter((args) => args[1] === "plug").map((args) => args.slice(2));
  const restore = (): unknown => rig.run("makeRestorer(); restoreStored()");
  const replug = (): unknown => rig.run("replugCheck.fn()");

  it("restores a state under the names the loaded plug-in has now", () => {
    rig.plug.current = `${BY_PATH} 7`;
    rig.mirror.state = snapshot(BY_PATH, 7, "defaults");
    restore();

    expect(rig.restored).toStrictEqual([snapshot(BY_PATH, 7, "saved")]);
  });

  it("confirms a restore of a state with no blob under the plug-in's new name", () => {
    const chunkless = (name: string, value: number): string =>
      JSON.stringify({
        origin: name,
        snapshot: { pluginname: name, pluginsaveduniqueid: 7, params: [value] },
      });

    rig.stored.state = chunkless(BY_NAME, 0.5);
    rig.plug.current = `${BY_PATH} 7`;
    rig.mirror.state = chunkless(BY_PATH, 0.1);
    restore();

    expect(rig.restored).toStrictEqual([chunkless(BY_PATH, 0.5)]);
    expect(rig.run("restoreCheck")).toBeNull();
  });

  it("restores nothing when the loaded plug-in already has the state", () => {
    rig.plug.current = `${BY_PATH} 7`;
    rig.mirror.state = snapshot(BY_PATH, 7, "saved");
    restore();

    expect(rig.restored).toStrictEqual([]);
  });

  it("leaves a state for another plug-in as it was stored", () => {
    rig.plug.current = BY_PATH;
    rig.mirror.state = snapshot(BY_PATH, 8, "defaults");
    restore();

    expect(rig.restored).toStrictEqual([snapshot(BY_NAME, 7, "saved")]);
  });

  it("leaves the state as it was stored when nothing is loaded", () => {
    restore();

    expect(rig.restored).toStrictEqual([snapshot(BY_NAME, 7, "saved")]);
  });

  it("loads a shared file by the id in the stored state", () => {
    restore();
    replug();

    expect(plugs()).toStrictEqual([[PATH, 7]]);
    expect(rig.run("pluginName()")).toBe("Serum 2");
  });

  it("loads the bare path when the id loads nothing", () => {
    loads.withId = null;
    restore();
    replug();

    expect(plugs()).toStrictEqual([[PATH, 7], [PATH]]);
    // The file's first plug-in, which may not be the one the name is for.
    expect(rig.run("pluginName()")).toBe("Serum2");
  });

  it("loads the plug-in once when the restore unloads it again", () => {
    restore();
    replug();
    rig.plug.current = null;
    replug();
    replug();

    expect(plugs()).toStrictEqual([[PATH, 7]]);
  });

  it("loads it again for a state Live restores later", () => {
    restore();
    replug();
    rig.plug.current = null;
    rig.stored.state = snapshot(BY_NAME, 7, "undone");
    rig.run("onStoredChange()");
    replug();

    expect(plugs()).toStrictEqual([
      [PATH, 7],
      [PATH, 7],
    ]);
  });

  describe("of a shared file's second plug-in, loaded by its name", () => {
    /** The plug-in id of the file's first plug-in; the second's is 7 */
    const FIRST = 8;

    // What load() stores then: no "sub" and no "id".
    beforeEach(() => {
      rig.storedName.dict = {
        name: "Serum 2 FX",
        file: "Serum 2 FX",
        format: "VST3",
        path: PATH,
      };
      rig.mirror.state = snapshot(BY_PATH, FIRST, "defaults");
    });

    it("loads it by the id in the stored state", () => {
      restore();
      replug();

      expect(sent.filter((args) => args[1] === "plug_vst3")).toStrictEqual([
        [0, "plug_vst3", "Serum 2 FX"],
      ]);
      expect(plugs()).toStrictEqual([[PATH, 7]]);
      expect(rig.plug.current).toBe(`${BY_PATH} 7`);
      expect(rig.run("pluginName()")).toBe("Serum 2 FX");
    });

    it("loads the bare path when the id loads nothing", () => {
      loads.withId = null;
      restore();
      replug();

      expect(plugs()).toStrictEqual([[PATH, 7], [PATH]]);
      expect(rig.run("pluginName()")).toBe("Serum2");
    });

    it("loads only the bare path when the stored id is 0", () => {
      rig.stored.state = snapshot(BY_NAME, 0, "saved");
      restore();
      replug();

      expect(plugs()).toStrictEqual([[PATH]]);
    });
  });
});
