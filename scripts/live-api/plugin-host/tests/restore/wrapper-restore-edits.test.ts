// Producer Pal
// Copyright (C) 2026 joyshmitz, Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import {
  DEFAULTS,
  EDITED,
  SAVED,
  blobState as state,
  blobStoredForm as storedForm,
  loadWrapper,
  type Rig,
} from "../wrapper-test-helpers.ts";

describe("wrapper saves only real edits over an unconfirmed restore", () => {
  let rig: Rig;

  beforeEach(() => {
    rig = loadWrapper();
    rig.mirror.state = DEFAULTS;
    rig.stored.state = SAVED;
    // A clock the test moves (see at()).
    rig.run(
      "globalThis.clock = 100000; Date.now = () => clock; globalThis.messnamed = () => {};",
    );
    rig.run("makeRestorer()");
    rig.restores.take = false;
    rig.run("adoptStored()");
  });

  // A try ends ignored and the retry restores at the current time.
  const check = (): void => {
    rig.run(
      "makeRestorer(); if (restoreCheck) { restoreCheck.started = 0; restoreCheck.samples = 99; } checkRestore();",
    );
  };

  const at = (ms: number): void => {
    rig.run(`clock = restoredAt + ${ms};`);
  };

  const pending = (): unknown => rig.run("restoreCheck != null");

  // The edit ended the check, and the poll that sees its state saves it.
  const expectCheckEndedAndNextPollSaves = (): void => {
    expect(pending()).toBe(false);
    rig.mirror.state = EDITED;
    rig.run('saveState("poll")');

    expect(rig.writes.at(-1)).toBe(storedForm("EDITED"));
  };

  // A request through request(). The plug-in's state turns `during` once the
  // handler has run; the wait then runs at once, 1500 ms later
  // (the stub Task never fires on its own), slots writing meanwhile if asked.
  // `handled` stands in for what the op's handler returns.
  const request = (
    req: object,
    during: string,
    { handled, slots = false }: { handled?: string; slots?: boolean } = {},
  ): void => {
    (rig.run("globalThis") as { afterHandle: () => void }).afterHandle = () => {
      rig.mirror.state = during;
    };

    rig.run(`
      globalThis.RealTask = Task;
      globalThis.realHandle = handle;
      Task = class extends RealTask {
        repeat() { clock += 1500; ${slots ? "slotWriteAt = clock;" : ""} this.fn(); }
      };
      handle = (r) => {
        const result = ${handled ?? "realHandle(r)"};
        afterHandle();
        return result;
      };
    `);
    rig.run(
      `request(1, ${JSON.stringify(JSON.stringify({ deviceId: "1", ...req }))}); Task = RealTask; handle = realHandle;`,
    );
  };

  it("doesn't save a refused write, though slots moved the plug-in meanwhile", () => {
    check();
    at(5000);
    request({ op: "write" }, EDITED, {
      handled: '{ params: [{ ok: false, kind: "missing" }] }',
      slots: true,
    });

    expect(rig.writes).toStrictEqual([]);
    expect(pending()).toBe(true);
  });

  it("saves a write the plug-in applies after the wait, ending the check", () => {
    check();
    at(5000);
    request({ op: "write" }, DEFAULTS, {
      handled: "{ params: [{ ok: true }] }",
    });

    expectCheckEndedAndNextPollSaves();
  });

  it("counts a set as an edit", () => {
    check();
    at(5000);
    request({ op: "set" }, EDITED, { handled: "{ params: [{ index: 1 }] }" });

    expect(rig.writes).toStrictEqual([storedForm("EDITED")]);
  });

  it("doesn't count a raw that changed nothing, like a get, as an edit", () => {
    check();
    at(5000);
    request({ op: "raw", message: ["get", 1] }, DEFAULTS);

    expect(rig.writes).toStrictEqual([]);
    expect(pending()).toBe(true);
  });

  it("counts a raw that changed the state as an edit", () => {
    check();
    at(5000);
    request({ op: "raw", message: ["program", 2] }, EDITED);

    expect(rig.writes).toStrictEqual([storedForm("EDITED")]);
  });

  it("saves a load made while a restore is pending", () => {
    check();
    rig.run(
      "globalThis.RealTask = Task; Task = class extends RealTask { repeat() { this.fn(); } };",
    );
    rig.mirror.state = EDITED;
    rig.run("settleThenFinish(1, {}); Task = RealTask;");

    expect(rig.writes).toStrictEqual([storedForm("EDITED")]);
  });

  it("doesn't take an echo late in the settle window as an edit", () => {
    check();
    at(2900);
    rig.run("markEdited();");
    rig.mirror.state = EDITED;
    at(3200);
    rig.run("flushEdit()");

    expect(rig.writes).toStrictEqual([]);
    expect(pending()).toBe(true);
  });

  it("saves a drag that runs on past the settle window", () => {
    check();
    at(2900);
    rig.run("markEdited();");
    at(3100);
    rig.run("markEdited();");
    rig.mirror.state = EDITED;
    at(3400);
    rig.run("flushEdit()");

    expect(rig.writes).toStrictEqual([storedForm("EDITED")]);
    expect(pending()).toBe(false);
  });

  it("saves a window edit after every restore was ignored", () => {
    check();
    check();
    check();
    at(5000);
    rig.run("markEdited();");
    rig.mirror.state = EDITED;
    rig.run("flushEdit()");

    expect(rig.writes).toStrictEqual([storedForm("EDITED")]);
    expect(rig.run("restoreFailed")).toBe(false);
  });

  // Param 5 is driven by slot 1, whose dial reads 0.
  const SLOT_PARAM = "slotOfIndex.set(5, 1);";

  // Playback starts: Live sends the slot's first value before it says it
  // plays, so pval takes it as a stopped change, then the slot writes.
  const playbackStarts = (): void => {
    rig.run(
      `${SLOT_PARAM} pval(5, 0.3); onTransport(["is_playing", 1]); pval(5, 0.4);`,
    );
  };

  // No probed plug-in moves linked params as automation starts, so another
  // param in that debounce is a window edit made as play was pressed.
  it("saves another param moving in the debounce playback started in", () => {
    check();
    at(5000);
    playbackStarts();
    rig.run("pval(2, 0.7);");
    rig.mirror.state = EDITED;
    rig.run("flushEdit()");

    expect(rig.writes).toStrictEqual([storedForm("EDITED")]);
    expect(pending()).toBe(false);
  });

  it("saves a slot's param edited in the window while stopped", () => {
    check();
    at(5000);
    rig.run(`${SLOT_PARAM} pval(5, 0.3);`);
    rig.mirror.state = EDITED;
    rig.run("flushEdit()");

    expect(rig.writes).toStrictEqual([storedForm("EDITED")]);
  });

  // A stopped preset change moves slot 1's param 5, and slot 2's param 6 lands
  // on its dial, which reads as a slot write. Live never starts playing.
  it.each([
    ["unconfirmed", 1, "pval(5, 0.3); clock += 1; pval(6, 0.4);"],
    ["unconfirmed", 1, "pval(6, 0.4); clock += 1; pval(5, 0.3);"],
    ["failed", 6, "pval(5, 0.3); clock += 1; pval(6, 0.4);"],
    ["failed", 6, "pval(6, 0.4); clock += 1; pval(5, 0.3);"],
  ])(
    "saves a stopped preset change to slots' params after a %s restore, in any report order",
    (_restore, checks, reports) => {
      for (let i = 0; i < checks; i++) {
        check();
      }

      at(5000);
      rig.dials.slotdial2 = 0.4;
      rig.run(`${SLOT_PARAM} slotOfIndex.set(6, 2);`);
      rig.mirror.state = EDITED;
      rig.run(reports);
      rig.run("flushEdit()");

      expect(rig.writes).toStrictEqual([storedForm("EDITED")]);
      expect(pending()).toBe(false);
      expect(rig.run("restoreFailed")).toBe(false);
    },
  );

  it("doesn't save playback's first values on a quick stop after a confirmed restore", () => {
    rig.mirror.state = SAVED;
    rig.run('saveState("poll")');
    at(5000);
    playbackStarts();
    rig.mirror.state = state("RAMP");
    rig.run('playing = false; saveState("stop")');

    expect(rig.writes).toStrictEqual([]);
  });

  it("keeps the restore check for slot writes at playback start", () => {
    check();
    at(5000);
    playbackStarts();
    rig.mirror.state = EDITED;
    rig.run("flushEdit()");

    expect(rig.writes).toStrictEqual([]);
    expect(pending()).toBe(true);
    expect(rig.posts.join("")).not.toContain("saving an edit");
  });

  it("keeps the restore check when playback stops within the debounce", () => {
    check();
    at(5000);
    playbackStarts();
    rig.mirror.state = EDITED;
    rig.run('saveState("stop")');

    expect(rig.writes).toStrictEqual([]);
    expect(pending()).toBe(true);
  });

  it("saves a window edit pending when playback stops, after slots started", () => {
    check();
    at(5000);
    playbackStarts();
    rig.run("pval(2, 0.7);");
    rig.mirror.state = EDITED;
    rig.run('saveState("stop")');

    expect(rig.writes).toStrictEqual([storedForm("EDITED")]);
  });

  it("saves a window edit later, though playback started earlier", () => {
    check();
    at(5000);
    playbackStarts();
    rig.mirror.state = state("SLOTS");
    rig.run("flushEdit()");
    at(9000);
    rig.run("playing = false; stoppedAt = 0; pval(2, 0.7);");
    rig.mirror.state = EDITED;
    rig.run("flushEdit()");

    expect(rig.writes).toStrictEqual([storedForm("EDITED")]);
  });

  // The plug-in's defaults are saved with it: the accepted cost of an edit
  // over a restore it ignored.
  it("ends the check for a window edit the state doesn't show yet", () => {
    check();
    at(5000);
    rig.run("pval(2, 0.7);");
    rig.run("flushEdit()");

    expectCheckEndedAndNextPollSaves();
  });

  it("saves a window edit back to a state a poll took as seen", () => {
    check();
    at(5000);
    rig.mirror.state = EDITED;
    rig.run('saveState("poll")');
    rig.mirror.state = state("OTHER");
    rig.run("pval(2, 0.7);");
    rig.mirror.state = EDITED;
    rig.run("flushEdit()");

    expect(rig.writes).toStrictEqual([storedForm("EDITED")]);
  });

  it("doesn't count a raw as an edit when slots moved the state", () => {
    check();
    at(5000);
    request({ op: "raw", message: ["get", 1] }, EDITED, { slots: true });

    expect(rig.writes).toStrictEqual([]);
    expect(pending()).toBe(true);
  });

  it("doesn't write back a refused write after an undo emptied vststate", () => {
    rig.mirror.state = SAVED;
    rig.run('saveState("poll")');
    rig.stored.state = null;
    rig.run("onStoredChange()");
    request({ op: "write" }, SAVED, {
      handled: '{ params: [{ ok: false, kind: "missing" }] }',
    });

    expect(rig.writes).toStrictEqual([]);
  });

  it("saves a window edit still in its debounce when the check fails", () => {
    check();
    check();
    at(5000);
    rig.run("markEdited();");
    rig.mirror.state = EDITED;
    check();
    at(5000);
    rig.run("flushEdit()");

    expect(rig.writes).toStrictEqual([storedForm("EDITED")]);
  });

  it("sees a late restore after an undo, with a window edit pending", () => {
    rig.run("lastSaved = null; restoreCheck = null; restoreFailed = true;");
    rig.run("markEdited();");
    rig.mirror.state = SAVED;
    rig.run('saveState("edit")');

    expect(rig.run("restoreFailed")).toBe(false);
    expect(rig.writes).toStrictEqual([]);
  });

  const retries = (): number =>
    rig.posts.join("").split("restore ignored, retrying").length - 1;
  const touched = (): unknown => rig.run("restoreCheck.touched");

  // Try 1 (3 s) decides before a poll 3 s in can run, so: try 1 ends ignored,
  // a poll in try 2 finds nothing changed, then a change no param event
  // reports (a preset from the plug-in's own browser) is polled `ms` into try
  // 2, and the try ends with the plug-in taking a retry.
  const pollSeesChangeInTry2At = (ms: number): void => {
    check();
    at(1000);
    rig.run("pollState()");
    rig.mirror.state = EDITED;
    at(ms);
    rig.run("pollState()");
    rig.restores.take = true;
    check();
  };

  it("doesn't restore over a change a poll saw after the settle window", () => {
    pollSeesChangeInTry2At(3000);

    expect(retries()).toBe(1);
    expect(rig.mirror.state).toBe(EDITED);
    expect(pending()).toBe(false);
    expect(rig.run("restoreFailed")).toBe(true);
    // The stored state is kept: nothing is written, now or on the next poll.
    rig.run("pollState()");
    expect(rig.writes).toStrictEqual([]);
    expect(rig.stored.state).toBe(SAVED);
  });

  it("restores over a change a poll saw in the settle window", () => {
    pollSeesChangeInTry2At(2000);

    expect(retries()).toBe(2);
    expect(rig.mirror.state).toBe(SAVED);
  });

  it("doesn't take a poll that finds nothing changed as a touch", () => {
    check();
    at(1000);
    rig.run("pollState()");
    at(4000);
    rig.run("pollState()");

    expect(touched()).toBe(false);
    rig.restores.take = true;
    check();
    expect(rig.mirror.state).toBe(SAVED);
  });

  // lastSaved is filled from the stored state, which the plug-in that ignored
  // the restore differs from: that's not a change.
  it("doesn't take an ignored undo restore as a change on the first poll after it", () => {
    rig.mirror.state = SAVED;
    rig.run('saveState("poll")');
    rig.stored.state = EDITED;
    rig.run("makeRestorer(); onStoredChange();");
    at(4000);
    rig.run("pollState()");

    expect(touched()).toBe(false);
    rig.restores.take = true;
    check();
    expect(rig.mirror.state).toBe(EDITED);
  });

  it("doesn't take a change slots made before the restore as a touch", () => {
    check();
    rig.run("slotWriteAt = clock - 100;");
    // The plug-in's own rewrite, taken as seen.
    rig.mirror.state = state("REWRITE");
    at(2000);
    rig.run("pollState()");
    rig.mirror.state = EDITED;
    at(3500);
    rig.run("pollState()");

    expect(touched()).toBe(false);
    // Try 2 ends on time (check() would count the slot write as after it).
    rig.restores.take = true;
    at(6000);
    rig.run("makeRestorer(); restoreCheck.samples = 99; checkRestore();");
    expect(rig.mirror.state).toBe(SAVED);
  });

  // restoredAt is still the last restore's.
  it("doesn't take a poll as a touch before the restore reaches the plug-in", () => {
    rig.mirror.state = SAVED;
    rig.run('saveState("poll")');
    rig.stored.state = EDITED;
    // No restorer: the restore waits for one.
    rig.run("onStoredChange();");
    rig.mirror.state = state("OTHER");
    at(1000);
    rig.run("pollState()");
    rig.mirror.state = state("MORE");
    at(4000);
    rig.run("pollState()");

    expect(rig.run("restoreCheck.ran")).toBe(false);
    expect(touched()).toBe(false);
  });

  it("doesn't count a restore into an empty vst~ as run", () => {
    const empty = loadWrapper(null);

    empty.stored.state = SAVED;
    empty.restores.take = false;
    empty.run(
      "makeRestorer(); adopted = true; restoreTried = true; onStoredChange();",
    );

    expect(empty.run("restoreCheck.ran")).toBe(false);
  });
});
