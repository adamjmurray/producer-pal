// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT
// Copyright (C) 2026 joyshmitz

import { beforeEach, describe, expect, it } from "vitest";
import { loadWrapper, type Rig } from "../wrapper-test-helpers.ts";

const snapshot = (id: number, blob: string): string =>
  JSON.stringify({ snapshot: { pluginsaveduniqueid: id, blob } });
// How vststate stores a snapshot: its blob in parts
const storedForm = (id: number, blob: string): string =>
  JSON.stringify({ snapshot: { pluginsaveduniqueid: id, blobparts: [blob] } });

const SAVED = snapshot(7, "SAVED");
// A plug-in's defaults carry its id too: it names the plug-in, not its state.
const DEFAULTS = snapshot(7, "DEFAULTS");
const EDITED = snapshot(7, "EDITED");

describe("wrapper keeps a stored state the plug-in didn't take", () => {
  let rig: Rig;

  beforeEach(() => {
    rig = loadWrapper();
    rig.mirror.state = DEFAULTS;
    rig.stored.state = SAVED;
    rig.run("makeRestorer()");
  });

  // The Set has loaded: restore, then adopt what the plug-in reports.
  const loadSet = (): void => {
    rig.run("adoptStored()");
  };

  // The restore check's last sample of a try, at the end of its window.
  const check = (): void => {
    rig.run(
      "restoredAt = 0; makeRestorer(); if (restoreCheck) { restoreCheck.started = 0; restoreCheck.samples = 99; } checkRestore();",
    );
  };

  // Every try ignored: the three quick retries, then the three slow tries.
  const fail = (): void => {
    for (let i = 0; i < 6; i++) {
      check();
    }
  };

  // The failed restore is cleared, and the next change is saved.
  const expectSavesAgain = (): void => {
    expect(rig.run("restoreFailed")).toBe(false);
    expect(change(snapshot(7, "MORE"))).toBeNull();
    expect(rig.writes).toStrictEqual([storedForm(7, "MORE")]);
  };

  // A request here sends the plug-in a change (set, write), unless sent is
  // false (a write with every param refused).
  const change = (
    state: string,
    why = "request",
    sent = why === "request",
  ): unknown => {
    rig.mirror.state = state;

    return rig.run(`saveState("${why}", ${sent})`);
  };

  it("saves edits once the plug-in took the restore", () => {
    loadSet();
    expect(rig.mirror.state).toBe(SAVED);
    check();

    expect(change(snapshot(7, "MORE"))).toBeNull();
    expect(rig.writes).toStrictEqual([storedForm(7, "MORE")]);
  });

  it("retries an ignored restore", () => {
    rig.restores.take = false;
    loadSet();
    rig.restores.take = true;
    check();

    expect(rig.mirror.state).toBe(SAVED);
    expect(rig.posts.join("")).toContain("restore ignored, retrying");

    check();

    expect(change(snapshot(7, "MORE"))).toBeNull();
    expect(rig.writes).toStrictEqual([storedForm(7, "MORE")]);
  });

  it("writes nothing over the stored state on a poll after every restore was ignored", () => {
    rig.restores.take = false;
    loadSet();
    fail();

    expect(rig.posts.join("")).toContain(
      "Plug may have ignored its saved state",
    );
    expect(rig.posts.join("")).toContain("stored id 7, 5 chars");
    change(EDITED, "poll");
    rig.run("pollState()");

    expect(rig.writes).toStrictEqual([]);
    expect(rig.stored.state).toBe(SAVED);
  });

  // A plug-in whose state shows a change late (Massive X) takes its restore
  // but still reports its old blob, which looks just like ignoring it.
  it("saves a request and a window edit after every restore was ignored", () => {
    rig.restores.take = false;
    loadSet();
    fail();

    expect(change(EDITED)).toBeNull();
    expect(change(snapshot(7, "EDITED2"), "edit")).toBeNull();
    expect(rig.writes).toStrictEqual([
      storedForm(7, "EDITED"),
      storedForm(7, "EDITED2"),
    ]);
    expect(rig.posts.join("")).toContain(
      "saving an edit over an unconfirmed restore",
    );
  });

  // A big plug-in's stored state is megabytes: a poll that finds nothing
  // changed must not parse it every 2 s while the failure stands.
  it("doesn't read the stored state on a poll that finds no change after every restore was ignored", () => {
    rig.restores.take = false;
    loadSet();
    fail();

    let reads = 0;
    const kept = rig.stored.state;

    Object.defineProperty(rig.stored, "state", {
      get: () => {
        reads++;

        return kept;
      },
    });
    rig.run("pollState(); pollState();");

    expect(reads).toBe(0);
    expect(rig.run("restoreFailed")).toBe(true);
  });

  it("saves a request made while a restore is pending, and doesn't restore over it", () => {
    rig.restores.take = false;
    loadSet();
    change(EDITED);
    rig.restores.take = true;
    fail();

    expect(rig.writes).toStrictEqual([storedForm(7, "EDITED")]);
    expect(rig.mirror.state).toBe(EDITED);
  });

  // A window "edit" in the settle window can be the plug-in's echo of the
  // restore, so it doesn't end the check; one after it does.
  it("takes a window edit in the settle window as saved, and saves one after it", () => {
    rig.restores.take = false;
    loadSet();
    change(EDITED, "edit");

    expect(rig.writes).toStrictEqual([]);

    check();
    change(snapshot(7, "EDITED2"), "edit");

    expect(rig.writes).toStrictEqual([storedForm(7, "EDITED2")]);
  });

  it("doesn't restore again over an edit made meanwhile", () => {
    rig.restores.take = false;
    loadSet();
    change(EDITED, "edit");
    rig.restores.take = true;
    check();

    expect(rig.mirror.state).toBe(EDITED);
    expect(rig.run("restoreFailed")).toBe(true);
  });

  it("takes a restore an early sample saw, though the blob changes after", () => {
    loadSet();
    rig.run("checkRestore()");
    // Vital changes its state on its own about a second after a restore.
    rig.mirror.state = snapshot(7, "SAVED-REWRITTEN");
    check();

    expect(rig.run("restoreCheck")).toBeNull();
    expect(rig.run("restoreFailed")).toBe(false);
  });

  it("keeps sampling until the settle window ends", () => {
    rig.restores.take = false;
    loadSet();
    rig.run("checkRestore()");

    expect(rig.run("restoreCheck?.tries")).toBe(1);
    expect(rig.run("restoreFailed")).toBe(false);
  });

  it("doesn't take a matching pluginsaveduniqueid as the stored state", () => {
    rig.restores.take = false;
    // A plug-in's defaults carry its id too.
    rig.mirror.state = snapshot(7, "DEFAULTS");
    loadSet();
    fail();

    expect(rig.run("restoreFailed")).toBe(true);
    change(snapshot(7, "EDITED"), "poll");
    expect(rig.stored.state).toBe(SAVED);
  });

  it("takes a restore by its blob when the stored id is 0", () => {
    rig.stored.state = snapshot(0, "SAVED");
    loadSet();
    check();

    expect(rig.run("restoreFailed")).toBe(false);
  });

  it("saves again once the plug-in holds the stored state", () => {
    rig.restores.take = false;
    loadSet();
    fail();
    change(snapshot(7, "SAVED"), "edit");

    expectSavesAgain();
  });

  // A write request, as Producer Pal sends it (no params: it changes nothing).
  const request = (): void => {
    rig.run(
      `request(1, ${JSON.stringify(JSON.stringify({ deviceId: "1", op: "write", params: [] }))})`,
    );
  };

  it("confirms the restore from the state a request found", () => {
    loadSet();
    request();

    expect(rig.run("restoreCheck")).toBeNull();
    expect(change(snapshot(7, "MORE"))).toBeNull();
    expect(rig.writes).toStrictEqual([storedForm(7, "MORE")]);
  });

  it("saves a request's change made before the restore took", () => {
    rig.restores.take = false;
    loadSet();
    request();

    expect(rig.run("restoreCheck?.tries")).toBe(1);
    expect(change(EDITED)).toBeNull();
    expect(rig.writes).toStrictEqual([storedForm(7, "EDITED")]);
    expect(rig.run("restoreCheck")).toBeNull();
  });

  it("drops a check whose stored state Live replaced", () => {
    rig.restores.take = false;
    loadSet();
    rig.stored.state = DEFAULTS;
    rig.run("onStoredChange()");

    expect(rig.run("restoreCheck")).toBeNull();
    expect(rig.run("restoreFailed")).toBe(false);
  });

  it("saves a reload of the same plug-in after an ignored restore", () => {
    rig.restores.take = false;
    loadSet();
    fail();
    rig.run(`
      tryLoad = () => ({ result: {}, problem: null });
      nameDevice = () => {}; saveName = () => {}; showName = () => {};
      readSlots = () => {};
      load({ file: "Plug" });
    `);

    // What settleThenFinish does once the fresh plug-in settles.
    expect(rig.run('saveState("request")')).toBeNull();
    expect(rig.writes).toStrictEqual([storedForm(7, "DEFAULTS")]);
  });

  it("drops a pending check when a load starts", () => {
    rig.restores.take = false;
    loadSet();
    rig.run(`
      tryLoad = () => ({ result: null, problem: "nothing loaded" });
      showName = () => {};
      try { load({ file: "Other" }); } catch {}
    `);

    expect(rig.run("restoreCheck")).toBeNull();
  });

  it("clears a failure when Live puts another state in vststate", () => {
    rig.restores.take = false;
    loadSet();
    fail();
    rig.stored.state = DEFAULTS;
    rig.run("onStoredChange()");

    expect(rig.run("restoreFailed")).toBe(false);
  });

  it("restores a redo though lastSaved still names its state", () => {
    const A = snapshot(7, "A");
    const B = snapshot(7, "B");

    rig.mirror.state = A;
    rig.stored.state = A;
    rig.run("lastSaved = stateOf();");
    // Undo: Live puts B in vststate, and the plug-in takes it.
    rig.stored.state = B;
    rig.run("onStoredChange()");
    expect(rig.mirror.state).toBe(B);
    // Redo, before any poll moved lastSaved off A.
    rig.run("makeRestorer();");
    rig.stored.state = A;
    rig.run("onStoredChange()");

    expect(rig.mirror.state).toBe(A);
  });

  it("saves a request that brings back the state an undo replaced", () => {
    const A = snapshot(7, "A");
    const B = snapshot(7, "B");

    rig.mirror.state = B;
    rig.stored.state = B;
    rig.run("adopted = true; lastSaved = stateOf();");
    // Undo: Live puts A in vststate, and the plug-in takes it.
    rig.stored.state = A;
    rig.run("onStoredChange()");
    expect(rig.mirror.state).toBe(A);

    expect(change(B)).toBeNull();
    expect(rig.writes).toStrictEqual([storedForm(7, "B")]);
  });

  // A write refused for every param sends nothing: saving would write the
  // plug-in's defaults over the stored state.
  it("doesn't save a request that sent nothing while the restore is pending", () => {
    rig.restores.take = false;
    loadSet();
    rig.run('saveState("poll")');

    expect(change(DEFAULTS, "request", false)).toBeNull();
    expect(rig.writes).toStrictEqual([]);
  });

  it("doesn't save a request that sent nothing after the restore failed", () => {
    rig.restores.take = false;
    loadSet();
    fail();
    rig.run('saveState("poll")');

    expect(change(DEFAULTS, "request", false)).toBeNull();
    expect(rig.writes).toStrictEqual([]);
  });

  it("refuses a request before the Set's restore has run", () => {
    rig.run("adopted = false;");

    expect(change(EDITED)).toMatch(/^not saved: the plug-in hasn't taken/);
    expect(rig.writes).toStrictEqual([]);

    loadSet();

    expect(rig.mirror.state).toBe(SAVED);
  });

  it("saves a load before the Set's restore has run, and doesn't restore over it", () => {
    rig.run(`
      adopted = false;
      tryLoad = () => ({ result: {}, problem: null });
      nameDevice = () => {}; saveName = () => {}; showName = () => {};
      readSlots = () => {};
      load({ file: "Plug" });
    `);

    expect(rig.run('saveState("request")')).toBeNull();
    expect(rig.writes).toStrictEqual([storedForm(7, "DEFAULTS")]);

    loadSet();

    expect(rig.mirror.state).toBe(DEFAULTS);
  });

  it("saves a request on a new wrapper before adoptStored", () => {
    rig.stored.state = null;
    rig.run("adopted = false;");

    expect(change(EDITED)).toBeNull();
    expect(rig.writes).toStrictEqual([storedForm(7, "EDITED")]);
  });

  it("saves a second request on a new wrapper before adoptStored", () => {
    rig.stored.state = null;
    rig.run("adopted = false;");
    change(EDITED);

    expect(change(snapshot(7, "MORE"))).toBeNull();
    expect(rig.writes).toHaveLength(2);
  });

  it("saves a request before adoptStored when the plug-in already holds the stored state", () => {
    rig.mirror.state = SAVED;
    rig.run("adopted = false; onStoredChange();");

    expect(change(EDITED)).toBeNull();
    expect(rig.writes).toStrictEqual([storedForm(7, "EDITED")]);
  });

  it("saves a load that settles after adoptStored", () => {
    rig.run(`
      adopted = false;
      tryLoad = () => ({ result: {}, problem: null });
      nameDevice = () => {}; saveName = () => {}; showName = () => {};
      readSlots = () => {};
      load({ file: "Plug" });
    `);
    loadSet();

    expect(change(DEFAULTS)).toBeNull();
    expect(rig.writes).toStrictEqual([storedForm(7, "DEFAULTS")]);
  });

  it("doesn't write back a first save that an undo took away", () => {
    rig.stored.state = null;
    rig.run("adopted = true; restoreTried = true;");
    change(EDITED);
    // Undo: vststate is empty again.
    rig.stored.state = null;
    rig.run('onStoredChange(); saveState("poll");');

    expect(rig.writes).toHaveLength(1);
  });

  it("answers a request that doesn't write the plug-in without a stateError while a restore is pending", () => {
    rig.restores.take = false;
    loadSet();

    // map and unmap save the slots, not the plug-in.
    expect(rig.run('saveState("request")')).toBeNull();
  });

  it("saves a retried request after an undo emptied vststate", () => {
    rig.stored.state = null;
    rig.run("adopted = true; restoreTried = true;");
    change(EDITED);
    rig.stored.state = null;
    rig.run("onStoredChange()");

    expect(change(EDITED)).toBeNull();
    expect(rig.writes).toHaveLength(2);
  });

  it("doesn't restore over a window edit that a map interrupted", () => {
    rig.restores.take = false;
    loadSet();
    rig.mirror.state = EDITED;
    rig.run("markEdited();");

    // map saves the slots, not the plug-in: no stateError for it.
    expect(rig.run('saveState("request")')).toBeNull();
    rig.restores.take = true;
    check();
    expect(rig.mirror.state).toBe(EDITED);
  });

  it("saves a window edit made before adoptStored when the plug-in already held its state", () => {
    rig.mirror.state = SAVED;
    rig.run("adopted = false; onStoredChange();");
    rig.mirror.state = EDITED;
    rig.run('saveState("edit")');
    loadSet();
    rig.run('saveState("poll")');

    expect(rig.writes).toStrictEqual([storedForm(7, "EDITED")]);
  });

  it("drops a restore waiting for a restorer when a load starts", () => {
    rig.run(`
      restorer = null;
      globalThis.soonCancelled = false;
      restoreSoon.cancel = () => { globalThis.soonCancelled = true; };
      tryLoad = () => ({ result: null, problem: "nothing loaded" });
      showName = () => {};
      try { load({ file: "Other" }); } catch {}
    `);

    expect(rig.run("globalThis.soonCancelled")).toBe(true);
  });

  it("doesn't restore its own write", () => {
    loadSet();
    check();
    change(snapshot(7, "MORE"));
    rig.restores.take = true;
    rig.mirror.state = snapshot(7, "LATER");
    rig.run("makeRestorer(); onStoredChange();");

    expect(rig.mirror.state).toBe(snapshot(7, "LATER"));
    expect(rig.run("restoreCheck")).toBeNull();
  });

  it("guards saves while a restore waits for a restorer", () => {
    loadSet();
    check();
    // The spare pattr was just used: the restore waits a tick.
    rig.run("restorer = null;");
    rig.stored.state = snapshot(7, "OTHER");
    rig.run("onStoredChange()");

    expect(change(EDITED)).toMatch(/^not saved: the plug-in hasn't taken/);
    expect(rig.writes).toStrictEqual([]);
  });

  it("doesn't restore again over an edit still in its debounce", () => {
    rig.restores.take = false;
    loadSet();
    rig.mirror.state = EDITED;
    rig.run("markEdited();");
    rig.restores.take = true;
    check();

    expect(rig.mirror.state).toBe(EDITED);
    expect(rig.run("restoreFailed")).toBe(true);
  });

  it("clears a failure when a request finds the stored state", () => {
    rig.restores.take = false;
    loadSet();
    fail();
    // The plug-in took its state late.
    rig.mirror.state = SAVED;
    request();

    expect(rig.run("restoreFailed")).toBe(false);
  });

  it("doesn't write back a stored state that differs only in key order", () => {
    loadSet();
    check();
    rig.stored.state = '{"snapshot":{"blob":"SAVED","pluginsaveduniqueid":7}}';
    rig.run("lastSaved = null; restoreCheck = null;");

    expect(change(SAVED)).toBeNull();
    expect(rig.writes).toStrictEqual([]);
  });

  it("writes nothing before the Set's restore has run", () => {
    rig.run("adopted = false;");
    rig.mirror.state = EDITED;
    rig.run('saveState("edit"); saveState("poll");');

    expect(rig.writes).toStrictEqual([]);

    loadSet();

    expect(rig.mirror.state).toBe(SAVED);
  });

  it("doesn't restore again over a request's change", () => {
    rig.restores.take = false;
    loadSet();
    change(EDITED);
    rig.restores.take = true;
    check();

    expect(rig.mirror.state).toBe(EDITED);
  });

  it("samples at least 3 times, however late its Tasks run", () => {
    rig.restores.take = false;
    loadSet();
    rig.run("restoreCheck.started = 0; checkRestore(); checkRestore();");

    expect(rig.run("restoreCheck?.fast")).toBe(0);

    rig.run("checkRestore();");

    expect(rig.run("restoreCheck?.fast")).toBe(1);
  });

  it("takes a restore that only the third try lands", () => {
    rig.restores.take = false;
    loadSet();
    check();
    rig.restores.take = true;
    check();
    check();

    expect(rig.run("restoreCheck")).toBeNull();
    expect(rig.run("restoreFailed")).toBe(false);
  });

  it("sees a late restore once the check has failed", () => {
    rig.restores.take = false;
    loadSet();
    fail();
    rig.mirror.state = SAVED;
    rig.run("pollState()");

    expectSavesAgain();
  });

  it("confirms a restore the plug-in took in the call", () => {
    loadSet();

    expect(rig.run("restoreCheck")).toBeNull();
  });

  it("waits for a request in flight before restoring again", () => {
    rig.restores.take = false;
    loadSet();
    rig.run("busy = 1;");
    rig.restores.take = true;
    check();

    expect(rig.mirror.state).toBe(DEFAULTS);
    expect(rig.run("restoreCheck?.tries")).toBe(1);

    rig.run("busy = 0;");
    check();

    expect(rig.mirror.state).toBe(SAVED);
  });

  it("compares a snapshot without a blob whatever its key order", () => {
    rig.restores.take = false;
    rig.stored.state = '{"snapshot":{"a":1,"b":2}}';
    rig.mirror.state = '{"snapshot":{"b":2,"a":1}}';
    loadSet();
    check();

    expect(rig.run("restoreFailed")).toBe(false);
  });

  it("doesn't restore again when the listener already did", () => {
    rig.restores.take = false;
    rig.run("restoreStored(); restoreTried = true; makeRestorer();");
    rig.restores.take = true;
    loadSet();

    expect(rig.mirror.state).toBe(DEFAULTS);
  });
});
