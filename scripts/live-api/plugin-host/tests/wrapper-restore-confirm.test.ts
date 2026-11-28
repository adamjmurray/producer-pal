// Producer Pal
// Copyright (C) 2026 joyshmitz
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import { loadWrapper, type Rig } from "./wrapper-test-helpers.ts";

const state = (blob: string): string =>
  JSON.stringify({ snapshot: { pluginsaveduniqueid: 7, blob } });
const storedForm = (blob: string): string =>
  JSON.stringify({ snapshot: { pluginsaveduniqueid: 7, blobparts: [blob] } });

const SAVED = state("SAVED");
const DEFAULTS = state("DEFAULTS");
const EDITED = state("EDITED");

describe("wrapper confirms a restore whenever it sees the plug-in took it", () => {
  let rig: Rig;

  beforeEach(() => {
    rig = loadWrapper();
    rig.mirror.state = DEFAULTS;
    rig.stored.state = SAVED;
    rig.run("makeRestorer()");
  });

  // An undo or redo restores while the device is up; the plug-in ignores it.
  const ignoredRestore = (): void => {
    rig.restores.take = false;
    rig.run("adopted = true; restoreTried = true; onStoredChange();");
  };

  const check = (): void => {
    rig.run(
      "restoredAt = 0; makeRestorer(); if (restoreCheck) { restoreCheck.started = 0; restoreCheck.samples = 99; } checkRestore();",
    );
  };

  it("saves a change after the check saw a late restore", () => {
    ignoredRestore();
    rig.mirror.state = EDITED;
    rig.run('saveState("poll")');
    rig.mirror.state = SAVED;
    check();
    rig.mirror.state = EDITED;

    expect(rig.run('saveState("request", true)')).toBeNull();
    expect(rig.writes).toStrictEqual([storedForm("EDITED")]);
  });

  it("saves an edit after a poll saw a late restore", () => {
    ignoredRestore();
    rig.mirror.state = SAVED;
    // Past the settle window, where an edit is taken as saved anyway.
    rig.run('restoredAt = 0; saveState("poll")');
    rig.mirror.state = EDITED;
    rig.run('saveState("edit")');
    check();

    expect(rig.run("restoreFailed")).toBe(false);
    expect(rig.writes).toStrictEqual([storedForm("EDITED")]);
  });

  it("drops a queued restore once the plug-in holds the stored state", () => {
    rig.run(`
      restorer = null;
      globalThis.soonCancelled = false;
      restoreSoon.cancel = () => { globalThis.soonCancelled = true; };
      adopted = true; restoreTried = true;
      onStoredChange();
    `);
    rig.run(`noteStoredHeld(${JSON.stringify(SAVED)})`);

    expect(rig.run("restoreCheck")).toBeNull();
    expect(rig.run("globalThis.soonCancelled")).toBe(true);
  });

  it("ends a pending check when a second restore finds the state held", () => {
    ignoredRestore();
    rig.mirror.state = SAVED;
    rig.run("restoreStored()");

    expect(rig.run("restoreCheck")).toBeNull();
  });

  it("takes a plug-in's rewrite after the Set's restore as saved", () => {
    rig.run("adopted = false; onStoredChange();");
    // Avenger rewrites its state a moment after a restore.
    rig.mirror.state = state("SAVED, rewritten");
    rig.run("adoptStored()");
    rig.run('restoredAt = 0; saveState("poll")');

    expect(rig.writes).toStrictEqual([]);
  });

  it("waits for raw's change, and notes a restore the plug-in took late", () => {
    rig.run(`
      ownDeviceId = () => "1";
      handle = () => ({});
      reply = () => {};
      restoreFailed = true;
      globalThis.waitedFrom = null;
      changeThenFinish = (id, result, before) => { globalThis.waitedFrom = before; };
    `);
    rig.mirror.state = SAVED;
    rig.run(
      'request(1, JSON.stringify({ deviceId: "1", op: "raw", message: [] }))',
    );

    expect(rig.run("globalThis.waitedFrom")).toBe(SAVED);
    expect(rig.run("restoreFailed")).toBe(false);
  });
});
