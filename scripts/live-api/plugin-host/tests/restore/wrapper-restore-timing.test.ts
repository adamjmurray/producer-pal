// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// When the wrapper restores, retries and adopts: on what it sees happen, with
// timers only as a fallback.

import { beforeEach, describe, expect, it } from "vitest";
import { blobState, loadWrapper, type Rig } from "../wrapper-test-helpers.ts";

const SAVED = blobState("SAVED");
const DEFAULTS = blobState("DEFAULTS");

describe("wrapper restore timing", () => {
  let rig: Rig;

  beforeEach(() => {
    rig = loadWrapper();
    rig.mirror.state = DEFAULTS;
    rig.stored.state = SAVED;
    rig.restores.take = false;
    rig.run(`
      globalThis.scheduled = [];
      restoreSoon.schedule = (ms) => scheduled.push(["restoreSoon", ms]);
      initTask.schedule = (ms) => scheduled.push(["initTask", ms]);
      makeRestorer();
    `);
  });

  const restore = (): unknown => rig.run("makeRestorer(); restoreStored()");
  // The check's last sample of a window, this long after the restore.
  const checkAfter = (ms: number): unknown =>
    rig.run(
      `makeRestorer(); restoreCheck.started = Date.now() - ${ms}; restoreCheck.samples = 99; checkRestore();`,
    );
  // Through JSON: an array made in the wrapper's context never equals ours.
  const scheduled = (): unknown =>
    JSON.parse(String(rig.run("JSON.stringify(scheduled)")));

  describe("a restore the plug-in ignored", () => {
    it("is retried after 250 ms when the state reads as before it", () => {
      restore();
      checkAfter(200);

      expect(rig.restored).toHaveLength(1);

      checkAfter(260);

      expect(rig.restored).toHaveLength(2);
    });

    it("waits twice as long for each quick retry", () => {
      restore();
      checkAfter(260);
      checkAfter(260);

      expect(rig.restored).toHaveLength(2);

      checkAfter(510);
      checkAfter(510);

      expect(rig.restored).toHaveLength(3);

      checkAfter(1010);

      expect(rig.restored).toHaveLength(4);
    });

    it("goes on to the slow tries after three quick ones", () => {
      restore();
      checkAfter(260);
      checkAfter(510);
      checkAfter(1010);
      checkAfter(2000);

      expect(rig.restored).toHaveLength(4);

      checkAfter(3010);

      expect(rig.restored).toHaveLength(5);
      expect(rig.run("restoreCheck.tries")).toBe(2);
    });

    it("waits the whole settle window when the state changed to something else", () => {
      restore();
      // Took the restore and wrote its state anew, or reports it late.
      rig.mirror.state = blobState("REWRITTEN");
      checkAfter(260);

      expect(rig.restored).toHaveLength(1);

      checkAfter(3010);

      expect(rig.restored).toHaveLength(2);
    });

    it("isn't retried quickly when nothing was loaded to take it", () => {
      rig.plug.current = null;
      restore();
      checkAfter(260);

      expect(rig.restored).toHaveLength(1);
    });
  });

  describe("a plug-in that loads", () => {
    it("is restored a tick later while a restore is unconfirmed", () => {
      rig.plug.current = null;
      restore();
      rig.plug.current = "Plug";
      rig.run("onPlugChange()");

      expect(scheduled()).toStrictEqual([["restoreSoon", 0]]);
    });

    it("is restored once per stored state, however often it changes", () => {
      restore();
      rig.run("onPlugChange(); onPlugChange();");

      expect(scheduled()).toStrictEqual([["restoreSoon", 0]]);
    });

    it("is left alone when no restore is waiting", () => {
      rig.restores.take = true;
      restore();
      rig.run("scheduled.length = 0; onPlugChange()");

      expect(scheduled()).toStrictEqual([]);
    });

    it("is left alone when it unloaded", () => {
      restore();
      rig.plug.current = null;
      rig.run("onPlugChange()");

      expect(scheduled()).toStrictEqual([]);
    });
  });

  describe("adopting the Set's state", () => {
    it("happens a tick after the plug-in is seen to hold it, not at the timer", () => {
      rig.restores.take = true;
      rig.run("adopted = false;");
      restore();

      expect(scheduled()).toStrictEqual([["initTask", 0]]);
    });

    it("waits while the restore is unconfirmed", () => {
      rig.run("adopted = false;");
      restore();

      expect(scheduled()).toStrictEqual([]);
    });

    it("says a saved plug-in is still loading until then, not missing", () => {
      rig.plug.current = null;
      rig.storedName.dict = { name: "Serum 2", file: "Serum2" };
      rig.run("adopted = false;");

      expect(rig.run("info().loading")).toBe(true);

      rig.run("adopted = true;");

      expect(rig.run("info().loading")).toBeUndefined();
      expect(rig.run("info().missing")).toBe("Serum 2");
    });

    it("isn't scheduled again from inside adoptStored", () => {
      rig.restores.take = true;
      rig.run("adopted = false; restoreTried = false; adoptStored();");

      expect(scheduled()).toStrictEqual([]);
      expect(rig.run("adopted")).toBe(true);
    });
  });
});
