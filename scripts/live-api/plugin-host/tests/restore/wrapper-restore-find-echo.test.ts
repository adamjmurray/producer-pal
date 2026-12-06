// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  DEFAULTS,
  SAVED,
  blobStoredForm as storedForm,
  loadWrapper,
  type Rig,
} from "../wrapper-test-helpers.ts";

// A plug-in that ignored its restore, so the stored state is kept. One param
// "P", shown as its value, that starts at START.
const START = 0.3;

function ignoredRestoreRig(): { rig: Rig; replies: () => unknown[] } {
  let current = START;
  const rig: Rig = loadWrapper("Plug", (...args) => {
    if (args[1] === "get") {
      rig.run(`pval(1, ${current}, "${current.toFixed(2)}")`);
    } else if (typeof args[2] === "number") {
      current = args[2];
    }
  });

  rig.mirror.state = DEFAULTS;
  rig.stored.state = SAVED;
  rig.run("globalThis.clock = 100000; Date.now = () => clock;");
  rig.run(
    "globalThis.replies = []; globalThis.messnamed = (...args) => replies.push(args);",
  );
  rig.run("makeRestorer()");
  rig.restores.take = false;
  rig.run("adoptStored()");
  rig.run('pname("P")');
  // The retry ends ignored, and the restore is made at the current time.
  rig.run(
    "makeRestorer(); if (restoreCheck) { restoreCheck.started = 0; restoreCheck.samples = 99; } checkRestore();",
  );
  // Past the settle window: an edit now would count.
  rig.run("clock = restoredAt + 5000;");

  return { rig, replies: () => rig.run("replies") as unknown[] };
}

const FIND = JSON.stringify(
  JSON.stringify({
    deviceId: "1",
    op: "find",
    index: 1,
    values: [{ text: "0.50" }],
  }),
);

// find replies at once, and a plug-in can echo its sweep after that. The
// wrapper must not take those echoes for an edit in the plug-in's window:
// saving then would write the plug-in's defaults over the stored sound.
describe("wrapper find over an unconfirmed restore", () => {
  const lateEchoes = (rig: Rig): void => {
    rig.run('pval(1, 1, "1.00"); pval(1, 0.5, "0.50"); pval(1, 0.3, "0.30");');
    rig.run("clock += 400; flushEdit();");
    rig.run('saveState("poll")');
  };

  it("doesn't save over the stored state for echoes after its reply", () => {
    const { rig, replies } = ignoredRestoreRig();

    rig.run(`request(1, ${FIND})`);

    expect(replies()).toHaveLength(1);

    lateEchoes(rig);

    // Still recorded: only the edit is ignored.
    expect(rig.run("state.values[1].value")).toBe(0.3);
    expect(rig.writes).toStrictEqual([]);
    expect(rig.run("restoreCheck != null || restoreFailed")).toBe(true);
    expect(rig.posts.join("")).not.toContain("saving an edit");
  });

  it("doesn't save for echoes after a find that failed", () => {
    const { rig, replies } = ignoredRestoreRig();

    rig.run("findValues = () => { throw new Error('x'); };");
    rig.run(`request(1, ${FIND})`);

    expect(String(replies()[0])).toContain('"success":false');

    lateEchoes(rig);

    expect(rig.writes).toStrictEqual([]);
  });

  it("still saves an edit in the plug-in's window after the echoes' time", () => {
    const { rig } = ignoredRestoreRig();

    rig.run(`request(1, ${FIND})`);
    rig.run("clock += 300;");
    rig.run('pval(1, 0.8, "0.80");');
    rig.run("clock += 400; flushEdit();");
    rig.run('saveState("poll")');

    expect(rig.writes).toStrictEqual([storedForm("DEFAULTS")]);
    expect(rig.posts.join("")).toContain("saving an edit");
  });
});
