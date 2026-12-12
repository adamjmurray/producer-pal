// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import { loadWrapper, makeNormal, type Rig } from "./wrapper-test-helpers.ts";

describe("wrapper saveState clears the pending edit", () => {
  let rig: Rig;

  beforeEach(() => {
    rig = loadWrapper();
    rig.run("lastSaved = null; restoredAt = 0; savedAt = 0; slotWriteAt = 0;");
    rig.stored.state = rig.mirror.state;
    rig.run("lastSaved = storedState();");
  });

  const pendingEdit = (): unknown => rig.run("markEdited(); edited");
  const edited = (): unknown => rig.run("edited");

  it("clears it after a write", () => {
    rig.mirror.state = '{"snapshot":{"a":2}}';
    pendingEdit();

    expect(rig.run('saveState("edit")')).toBeNull();
    expect(rig.writes).toStrictEqual(['{"snapshot":{"a":2}}']);
    expect(edited()).toBe(false);
  });

  it("clears it when an edit left the state unchanged", () => {
    expect(pendingEdit()).toBe(true);

    expect(rig.run('saveState("edit")')).toBeNull();
    expect(rig.writes).toStrictEqual([]);
    expect(edited()).toBe(false);
  });

  it("clears it when the edit lands in the restore settle window", () => {
    rig.mirror.state = '{"snapshot":{"a":2}}';
    rig.run("restoredAt = Date.now();");
    pendingEdit();

    expect(rig.run('saveState("edit")')).toBeNull();
    expect(rig.writes).toStrictEqual([]);
    expect(edited()).toBe(false);
  });

  it("clears it when Live already stores the current state", () => {
    rig.mirror.state = '{"snapshot":{"a":2}}';
    rig.stored.state = rig.mirror.state;
    pendingEdit();

    expect(rig.run('saveState("edit")')).toBeNull();
    expect(rig.writes).toStrictEqual([]);
    expect(edited()).toBe(false);
  });

  it("lets the poll save a later change after a no-op edit", () => {
    pendingEdit();
    rig.run('saveState("edit")');
    rig.mirror.state = '{"snapshot":{"a":3}}';
    rig.run("pollState()");

    expect(rig.writes).toStrictEqual(['{"snapshot":{"a":3}}']);
  });

  it("clears it when there is no plug-in to store", () => {
    const empty = loadWrapper(null);

    expect(empty.run("lastSaved = null; markEdited(); edited")).toBe(true);
    expect(empty.run('saveState("edit")')).toBeNull();
    expect(empty.run("edited")).toBe(false);
  });

  it("reports a failed write and lets the poll retry it", () => {
    rig.mirror.state = '{"snapshot":{"a":4}}';
    rig.failWrites.on = true;
    pendingEdit();

    expect(rig.run('saveState("edit")')).toBe(
      "could not save the plug-in state: boom",
    );
    expect(edited()).toBe(false);

    rig.failWrites.on = false;
    rig.run("pollState()");

    expect(rig.writes).toStrictEqual(['{"snapshot":{"a":4}}']);
  });
});

describe("wrapper change wait", () => {
  let rig: Rig;

  // Start a write's wait (it sent a param) and hand back its "done yet?" check.
  const startWait = (): (() => unknown) => {
    rig.run(
      "var waitDone; finishWhen = (ms, id, result, done) => { waitDone = done; };",
    );
    rig.run(
      "sentParams.set(1, { index: 1, old: 0.1, value: 0.5, steps: 9 }); lastWriter.set(1, writeSeq);",
    );
    rig.run('changeThenFinish(1, {}, readState(), { op: "set" });');

    return () => rig.run("waitDone()");
  };

  beforeEach(() => {
    rig = loadWrapper();
    // Learned to show a write on time: the fast path.
    makeNormal(rig);
  });

  it("keeps waiting while the state is unchanged", () => {
    expect(startWait()()).toBe(false);
  });

  it("ends when the state has changed on two polls in a row", () => {
    const done = startWait();

    rig.mirror.state = '{"snapshot":{"a":2}}';

    expect(done()).toBe(false);
    expect(done()).toBe(true);
  });

  it("doesn't end on a change that goes away, or keeps changing", () => {
    const done = startWait();
    const before = rig.mirror.state;

    rig.mirror.state = '{"snapshot":{"a":2}}';

    expect(done()).toBe(false);

    rig.mirror.state = before;

    expect(done()).toBe(false);

    rig.mirror.state = '{"snapshot":{"a":2}}';

    expect(done()).toBe(false);

    rig.mirror.state = '{"snapshot":{"a":3}}';

    expect(done()).toBe(false);
    expect(done()).toBe(true);
  });

  it("waits as before when nothing was sent", () => {
    rig.run(
      "var waitDone; finishWhen = (ms, id, result, done) => { waitDone = done; };",
    );
    rig.run('changeThenFinish(1, {}, readState(), { op: "write" });');
    rig.mirror.state = '{"snapshot":{"a":2}}';

    expect(rig.run("waitDone()")).toBe(true);
  });

  it("keeps waiting when the state can't be read", () => {
    const done = startWait();

    rig.run('stateOf = () => { throw new Error("busy"); };');

    expect(done()).toBe(false);
  });

  describe("when the read before the write fails", () => {
    const replies = (): unknown =>
      JSON.parse(String(rig.run("JSON.stringify(replies)")));

    const send = (op: string): void => {
      rig.run(`
        ownDeviceId = () => "1";
        handle = () => ({ params: [{ ok: true }], sent: [1] });
        globalThis.replies = [];
        reply = (id, payload) => replies.push(payload);
        var waitDone, waitSave;
        finishWhen = (ms, id, result, done, save) => { waitDone = done; waitSave = save; };
        stateOf = () => { throw new Error("busy"); };
      `);
      rig.run(`request(1, JSON.stringify({ deviceId: "1", op: "${op}" }))`);
    };

    it("waits out the cap, then saves the write", () => {
      rig.run("lastSaved = readState();");
      send("set");

      expect(replies()).toStrictEqual([]);

      rig.run(`stateOf = () => '{"snapshot":{"a":2}}';`);

      expect(rig.run("waitDone()")).toBe(false);

      rig.run("const realNow = Date.now; Date.now = () => realNow() + 300;");

      expect(rig.run("waitDone()")).toBe(true);

      rig.run("waitSave()");

      expect(rig.writes).toStrictEqual(['{"snapshot":{"a":2}}']);
      expect(replies()).toStrictEqual([
        { success: true, params: [{ ok: true }], sent: [1] },
      ]);
    });

    it("doesn't count a raw as a change", () => {
      const sent = "sentChange({ op: 'raw' }, { sent: [1] }, null, Date.now())";

      expect(rig.run(sent)).toBe(false);
    });

    it("doesn't wait when no plug-in is loaded", () => {
      rig.plug.current = null;
      send("set");

      expect(rig.run("typeof waitDone")).toBe("undefined");
      expect(replies()).toHaveLength(1);
      expect(rig.writes).toStrictEqual([]);
    });
  });
});

describe("wrapper reads the stored state once", () => {
  let rig: Rig;

  beforeEach(() => {
    rig = loadWrapper();
    rig.stored.state = rig.mirror.state;
    rig.run("makeRestorer(); lastSaved = storedState();");
  });

  // A big plug-in's stored state is megabytes to rebuild on every read.
  const countReads = (): (() => number) => {
    let reads = 0;
    let kept = rig.stored.state;

    Object.defineProperty(rig.stored, "state", {
      get: () => {
        reads++;

        return kept;
      },
      set: (value: string | null) => {
        kept = value;
      },
    });

    return () => reads;
  };

  it("for a request's save", () => {
    rig.mirror.state = '{"snapshot":{"a":2}}';

    const reads = countReads();

    expect(rig.run('saveState("request", true)')).toBeNull();
    expect(rig.writes).toStrictEqual(['{"snapshot":{"a":2}}']);
    expect(reads()).toBe(1);
  });

  it("when Live puts another state in vststate", () => {
    rig.stored.state = '{"snapshot":{"a":3}}';

    const reads = countReads();

    rig.run("onStoredChange()");

    expect(rig.restored).toStrictEqual(['{"snapshot":{"a":3}}']);
    expect(reads()).toBe(1);
  });
});
