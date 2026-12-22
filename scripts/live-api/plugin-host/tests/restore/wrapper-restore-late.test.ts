// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// The late restore and the debug `raw` op, against the order Max calls the
// currentplug listener in.

import { beforeEach, describe, expect, it } from "vitest";
import { blobState, loadWrapper, type Rig } from "../wrapper-test-helpers.ts";

const SAVED = blobState("SAVED");
const DEFAULTS = blobState("DEFAULTS");

describe("wrapper restore and plug-in changes", () => {
  let rig: Rig;

  beforeEach(() => {
    rig = loadWrapper(null);
    rig.stored.state = SAVED;
    rig.restores.take = false;
    rig.run(`
      globalThis.scheduled = [];
      restoreSoon.schedule = (ms) => scheduled.push(["restoreSoon", ms]);
      lateRestoreTask.schedule = (ms) => scheduled.push(["lateRestoreTask", ms]);
      makeRestorer();
      watchStored();
    `);
  });

  const restore = (): unknown => rig.run("makeRestorer(); restoreStored()");

  // The check's last sample of each window, this long after its restore.
  const sampleAt = (...times: number[]): void => {
    // A restorer each time: a restore uses it up.
    rig.run(`
      for (const ms of ${JSON.stringify(times)}) {
        makeRestorer();
        restoreCheck.started = Date.now() - ms;
        restoreCheck.samples = 99;
        checkRestore();
      }
    `);
  };

  // The check's three slow tries, with no plug-in loaded.
  const giveUp = (): void => sampleAt(3010, 6010, 12010);
  const scheduled = (): unknown =>
    JSON.parse(String(rig.run("JSON.stringify(scheduled)")));

  const pluginLoads = (): void => {
    rig.plug.current = "Plug";
    rig.mirror.state = DEFAULTS;
  };

  describe("a late restore still due", () => {
    it("is dropped when the wrapper's own reload starts a new check first", () => {
      // The check gives up with nothing loaded.
      restore();

      giveUp();

      expect(rig.run("lateRestore")).toBe("due");

      // The wrapper loads the plug-in, which starts a check before the
      // currentplug listener runs; that check reaches it, and it ignores it.
      pluginLoads();
      restore();

      sampleAt(260, 510, 1010, 3010, 6010, 12010);

      expect(rig.run("restoreFailed")).toBe(true);

      const restored = rig.restored.length;

      rig.firePlugChange();

      expect(scheduled()).toStrictEqual([]);
      expect(rig.restored).toHaveLength(restored);
    });

    it("still restores a plug-in that loads after the check gave up", () => {
      restore();

      giveUp();

      pluginLoads();
      rig.firePlugChange();

      expect(scheduled()).toStrictEqual([["lateRestoreTask", 0]]);
    });
  });

  describe("a raw message that loads a plug-in", () => {
    const rawRequest = (message: string[]): void => {
      rig.run(`
        ownDeviceId = () => "1";
        reply = () => {};
        changeThenFinish = () => {};
        request(1, JSON.stringify({ deviceId: "1", op: "raw", message: ${JSON.stringify(message)} }));
      `);
    };

    it.each(["plug", "plug_vst3", "plug_au"])(
      "ends a pending restore, as %s does",
      (message) => {
        pluginLoads();
        restore();

        expect(rig.run("restoreCheck != null")).toBe(true);

        rawRequest([message, "Other"]);
        rig.firePlugChange();

        expect(rig.run("restoreCheck")).toBeNull();
        expect(rig.run("storedReplaced")).toBe(true);
        expect(scheduled()).not.toContainEqual(["restoreSoon", 0]);
      },
    );

    it("leaves a pending restore alone for a message that doesn't load one", () => {
      pluginLoads();
      restore();
      rawRequest(["get", "-2"]);

      expect(rig.run("restoreCheck != null")).toBe(true);
      expect(rig.run("storedReplaced")).toBe(false);
    });
  });
});
