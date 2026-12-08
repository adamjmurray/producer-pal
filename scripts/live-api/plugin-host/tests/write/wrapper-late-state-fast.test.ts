// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// How a plug-in becomes normal (two verdicts in a row), what the fast path does
// with it, and what happens when it turns out not to be: no write is lost.

import { describe, expect, it } from "vitest";
import { blobStoredForm } from "../wrapper-test-helpers.ts";
import { setup, type Setup, values, WAIT } from "./late-state-rig.ts";

// A plug-in learned normal.
function normal(extra = {}): Setup {
  const s = setup({ lateMs: 0, stamp: 1, ...extra });

  s.write(0.5);
  s.write(0.7);
  expect(s.late()).toBe(false);

  return s;
}

describe("wrapper becoming normal", () => {
  it("needs two normal verdicts in a row", () => {
    const s = setup({ lateMs: 0 });

    s.write(0.5);

    expect(s.late()).toBeNull();
    expect(s.rig.run("lag.normals")).toBe(1);

    s.write(0.6);

    expect(s.late()).toBe(false);
  });

  it("starts the count again on a doubt", () => {
    const s = setup({ lateMs: 0, transientField: true });

    s.write(0.5);
    // The early read shows something else: a doubt, same state length.
    s.plugin.model = { lateMs: 0, transient: true };
    s.write(0.6);

    expect(s.rig.run("lag.normals")).toBe(0);

    s.plugin.model = { lateMs: 0, transientField: true };
    s.write(0.7);

    expect(s.late()).toBeNull();

    s.write(0.8);

    expect(s.late()).toBe(false);
  });

  it("starts the count again when a state with noise has another length", () => {
    const s = setup({ lateMs: 0, stamp: 1 });

    s.write(0.5);
    s.plugin.model = { lateMs: 0, stamp: 1, transientField: true };
    s.write(0.6);

    expect(s.late()).toBeNull();
    expect(s.rig.run("lag.normals")).toBe(1);
  });

  it("starts over, positional, when a noise-free plug-in first shows noise", () => {
    const s = setup({ lateMs: 0 });

    s.write(0.5);

    expect(s.rig.run("lag.clean")).toBe(true);
    expect(s.rig.run("lag.normals")).toBe(1);

    s.plugin.model = { lateMs: 0, stamp: 1 };
    s.write(0.6);

    expect(s.rig.run("lag.clean")).toBe(false);
    expect(s.rig.run("lag.normals")).toBe(1);
    expect(s.rig.run("lag.length")).toBeGreaterThan(0);
    expect(s.late()).toBeNull();

    s.write(0.7);

    expect(s.late()).toBe(false);
  });

  it("is settled late by a late verdict at any time", () => {
    const s = setup({ lateMs: 0 });

    s.write(0.5);
    s.plugin.model = { lateMs: 250, resendAfterMs: 250 };
    s.write(0.7);

    expect(s.late()).toBe(true);
    expect(values(s)).toStrictEqual(["0.5", "0.7"]);
  });

  it("keeps the noise zone and the length it learned", () => {
    const s = normal();

    expect(s.rig.run("lag.length")).toBeGreaterThan(0);
    expect(s.rig.run("lag.zone.size")).toBeGreaterThan(0);
  });
});

describe("wrapper fast path of a normal plug-in", () => {
  it("doesn't take a timestamp for the write", () => {
    // The timestamp moves at 5 ms, the value only at 100 ms.
    const s = normal();

    s.plugin.model = { lateMs: 100, stamp: 1, sticks: false };

    const took = s.write(0.9);

    expect(took).toBeGreaterThanOrEqual(100);
    expect(took).toBeLessThan(WAIT);
    expect(values(s).at(-1)).toBe("0.9");
    expect(s.late()).toBe(false);
  });

  it("leaves a write that moved nothing as it is: saved at the cap, not demoted", () => {
    const s = normal();

    const took = s.write(0.7);

    expect(took).toBeGreaterThanOrEqual(250);
    expect(took).toBeLessThan(300);
    expect(s.late()).toBe(false);
    expect(values(s).at(-1)).toBe("0.7");
  });

  it("demotes a plug-in that turns late, and still saves the write right", () => {
    const s = normal();

    // Its early reads stick, and sending the same value again doesn't help.
    s.plugin.model = { lateMs: 150, stamp: 1 };

    const took = s.write(0.9);

    // Unknown again, with the tries it used; the slow path's read, then its
    // retry's through the old value.
    expect(s.rig.run("lag.tries")).toBeGreaterThanOrEqual(2);
    expect(s.rig.run("lag.normals")).toBeLessThanOrEqual(1);
    expect(s.late()).not.toBe(false);
    expect(took).toBeGreaterThanOrEqual(2 * WAIT);
    expect(values(s).at(-1)).toBe("0.9");
    expect(s.rig.writes).toHaveLength(3);
    expect(s.replies()).toHaveLength(3);
    s.expectDown();
  });

  it("demotes a plug-in whose state is no longer the length it learned", () => {
    const s = normal();

    s.plugin.model = { lateMs: 0, stamp: 1, grows: true };

    const took = s.write(0.9);

    expect(s.late()).not.toBe(false);
    expect(took).toBeGreaterThanOrEqual(WAIT);
    expect(values(s).at(-1)).toBe("0.9");
    s.expectDown();
  });

  it("is never demoted by a write another request took over", () => {
    const s = normal();

    // The param is taken over by a slot: nothing to see, nothing to demote.
    s.rig.run("slotOfIndex.set(1, 1);");

    const took = s.write(0.7);

    expect(took).toBeLessThan(300);
    expect(s.late()).toBe(false);
  });
});

describe("wrapper plug-in with no noise whose state changes length", () => {
  // Serum 2: no timestamp, but the state is longer or shorter with its values.
  const varies = (extra = {}): Setup => {
    const s = setup({ lateMs: 0, varies: true, ...extra });

    s.write(0.5);
    s.write(0.7);

    return s;
  };

  it("learns normal in two writes, and is fast", () => {
    const s = varies();

    expect(s.late()).toBe(false);
    expect(s.rig.run("lag.clean")).toBe(true);
    expect(s.rig.run("lag.length")).toBeNull();

    const took = s.write(0.9);

    expect(took).toBeLessThanOrEqual(20);
    expect(values(s)).toStrictEqual(["0.5", "0.7", "0.9"]);
    s.expectDown();
  });

  it("is not demoted for the length it changes", () => {
    const s = varies();

    s.write(0.3);
    s.write(0.8);

    expect(s.late()).toBe(false);
    expect(values(s)).toStrictEqual(["0.5", "0.7", "0.3", "0.8"]);
  });

  it("is demoted when it turns late, and nothing is lost", () => {
    const s = varies();

    s.plugin.model = { lateMs: 150, varies: true };
    s.write(0.9);

    expect(s.late()).not.toBe(false);
    expect(values(s).at(-1)).toBe("0.9");
    s.expectDown();
  });
});

describe("wrapper demotion", () => {
  it("goes back to unknown, keeping its tries, when a normal plug-in ignores a write", () => {
    const s = normal();
    const tries = s.rig.run("lag.tries");

    // The state shows only a timestamp: the raw value moved, the plug-in didn't.
    s.plugin.model = { lateMs: 0, stamp: 1, blind: true };
    s.write(0.9);

    expect(s.late()).toBeNull();
    expect(s.rig.run("lag.tries")).toBe(tries);
    expect(s.rig.run("lag.normals")).toBe(0);
    expect(s.replies()).toHaveLength(3);
    s.expectDown();
  });

  it("sends a retry through the old value, to the new", () => {
    const s = normal();
    const had = s.plugin.sends.length;

    s.plugin.model = { lateMs: 150, stamp: 1 };
    s.write(0.9);

    const sent = JSON.stringify(s.plugin.sends.slice(had));

    expect(sent).toContain("[1,0.9],[1,0.7],[1,0.9]");
    expect(values(s).at(-1)).toBe("0.9");
  });

  // Run a demoting write, and `during` once it has waited 50 ms.
  const interrupted = (during: (s: Setup) => void): Setup => {
    const s = normal();
    const had = s.plugin.sends.length;

    s.plugin.model = { lateMs: 150, stamp: 1 };

    const begun = s.time.now;
    let fired = false;

    s.start(0.9);
    s.finish(() => {
      if (!fired && s.time.now === begun + 50) {
        fired = true;
        during(s);
      }
    });

    // Only the write itself was sent: nothing went to what replaced it.
    expect(s.plugin.sends).toHaveLength(had + 1);
    expect(s.replies()).toHaveLength(3);
    s.expectDown();

    return s;
  };

  it("sends nothing to a plug-in swapped in during the fast wait", () => {
    const s = interrupted((rig) => {
      rig.rig.plug.current = "Other";
    });

    expect(s.late()).toBeNull();
    expect(s.tries()).toBe(0);
  });

  it("neither demotes nor sends when a restore lands during the fast wait", () => {
    const s = interrupted((rig) => {
      rig.rig.stored.state = blobStoredForm("v=0.9");
      rig.rig.run("onStoredChange()");
    });

    expect(s.late()).toBe(false);
  });
});

describe("wrapper retry that knows the noise", () => {
  it("sends the last write again when it is still the old state but for the timestamp", () => {
    // The last send of the nudge is slow: the early read of the old state
    // sticks, with a new timestamp. The retry's changes are fresh.
    const queue: { lateMs: number; sticks: boolean }[] = [];
    const s = setup({
      lateMs: 0,
      stamp: 1,
      draw: () => queue.shift() ?? { lateMs: 0, sticks: true },
    });

    s.write(0.5);
    s.write(0.6);
    expect(s.late()).toBe(false);

    // Back to unknown, so the next write learns again; its zone is known.
    s.rig.run("lag.late = null; lag.normals = 0; lag.tries = 0;");
    queue.push(
      { lateMs: 100, sticks: true },
      { lateMs: 100, sticks: true },
      { lateMs: 1600, sticks: true },
    );

    const had = s.plugin.sends.length;

    s.write(0.8);

    // The write, the nudge's two sends, then the retry through the old value.
    expect(s.plugin.sends.slice(had)).toStrictEqual([
      [1, 0.8],
      [1, 0.6],
      [1, 0.8],
      [1, 0.6],
      [1, 0.8],
    ]);
    expect(values(s).at(-1)).toBe("0.8");
  });
});

describe("wrapper call that retried", () => {
  // The write shows `lateMs` late, its retry's changes 100 ms.
  const retried = (lateMs: number): Setup => {
    const queue = [{ lateMs, sticks: true }];

    return setup({
      lateMs: 0,
      draw: () => queue.shift() ?? { lateMs: 100, sticks: true },
    });
  };

  const twoParams = {
    op: "write",
    entries: [
      { index: 2, value: 0.5, old: 0.1, steps: 50 },
      { index: 1, value: 0.5, old: 0.1, steps: 50 },
    ],
  };

  it.each([1550, 1700])(
    "saves what it reads and learns nothing, at %i ms late",
    (lateMs) => {
      const s = retried(lateMs);

      s.send(twoParams);
      s.finish();

      // Two sends, then the retry through the old values: no nudge after.
      expect(s.plugin.sends).toHaveLength(6);
      expect(s.tries()).toBe(0);
      expect(s.late()).toBeNull();
      expect(values(s)).toStrictEqual(["0.5"]);
      s.expectDown();
    },
  );

  it.each([
    ["a toggle", 2],
    ["a param of unknown steps", null],
  ])("sends %s again as it was, not through its old value", (_name, steps) => {
    const s = setup({ lateMs: 0, blind: true });

    s.start(0.5, "write", { steps });
    s.finish();

    expect(s.plugin.sends).toStrictEqual([
      [1, 0.5],
      [1, 0.5],
    ]);
  });
});

describe("wrapper demotion of a call another request overtook", () => {
  it("sends nothing over the value the other request wrote", () => {
    const s = normal();
    const had = s.plugin.sends.length;
    const begun = s.time.now;
    let fired = false;

    // The state's length changes, which demotes the first write.
    s.plugin.model = { lateMs: 0, stamp: 1, grows: true };
    s.start(0.9);
    s.finish(() => {
      if (!fired && s.time.now === begun) {
        fired = true;
        s.start(0.4, "set", { old: 0.9 });
      }
    });

    const sent = s.plugin.sends.slice(had).map(([, value]) => value);

    // Its own write, then the other's; nothing of the first one after.
    expect(sent).toStrictEqual([0.9, 0.4]);
    expect(s.plugin.value).toBe(0.4);
    expect(s.replies().length).toBeGreaterThanOrEqual(4);
    s.expectDown();
  });
});

describe("wrapper wait whose check throws", () => {
  it("ends, saves, replies and comes down", () => {
    const s = normal();

    s.rig.run("differsOutside = () => { throw new Error('check'); };");

    const replies = s.replies().length;

    s.write(0.9);

    expect(s.replies()).toHaveLength(replies + 1);
    expect(s.replies().at(-1)?.success).toBe(true);
    s.expectDown();
  });
});

describe("wrapper demotion decision by what a param shows", () => {
  // The model never shows the write, so the fast wait runs to its cap.
  const ignored = (shown?: boolean): { s: Setup; took: number } => {
    const s = normal();

    s.plugin.model = { lateMs: 0, stamp: 1, blind: true };

    return { s, took: s.write(0.9, "write", { shown }) };
  };

  it("doesn't demote when the param shows the same as before", () => {
    // A stepped param rewritten to the step it is on.
    const { s, took } = ignored(false);

    expect(took).toBeLessThan(WAIT);
    expect(s.late()).toBe(false);
  });

  it.each([true, undefined])("demotes when it shows %s", (shown) => {
    const { s } = ignored(shown);

    expect(s.late()).toBeNull();
  });
});

describe("wrapper write that sent nothing", () => {
  it.each([
    ["a write with every entry refused", { op: "write", entries: [] }],
    ["a set with no params", { op: "set", entries: [] }],
    ["a raw that sends nothing", { op: "raw", entries: [], sent: [] }],
  ])("doesn't wait the slow time for %s", (_name, req) => {
    const s = setup({ lateMs: 0 });

    s.send(req);

    expect(s.finish()).toBeLessThan(WAIT);
    expect(s.replies()).toHaveLength(1);
    s.expectDown();
  });

  it("makes no read for a set or raw beyond the one before it", () => {
    const s = setup({ lateMs: 0 });

    s.rig.run(
      "globalThis.reads = 0; globalThis.RealRead = readState; readState = () => { reads++; return RealRead(); };",
    );
    s.write(0.5, "set");

    expect(s.rig.run("reads")).toBe(1);
  });
});

describe("wrapper write to a plug-in that sometimes shows a change at once", () => {
  // SWAM: a timestamp, and each change is fresh after 0 to 200 ms (mostly
  // soon), its early reads sticking or not, at random.
  const swam = (seed: number): Setup => {
    let x = seed;

    const next = (): number => {
      x = (Math.imul(x, 1664525) + 1013904223) >>> 0;

      return x / 2 ** 32;
    };

    return setup({
      lateMs: 0,
      stamp: 1,
      resendAfterMs: 250,
      draw: () => ({
        lateMs: Math.floor(next() ** 3 * 200),
        sticks: next() < 0.5,
      }),
    });
  };

  it.each([1, 2, 3, 4, 5, 6, 7, 8])(
    "always saves the last written value (seed %i)",
    (seed) => {
      const s = swam(seed);
      const written = [
        0.5, 0.6, 0.7, 0.8, 0.9, 0.3, 0.4, 0.2, 0.5, 0.6, 0.7, 0.8,
      ];

      for (const [i, value] of written.entries()) {
        s.write(value);

        // What a copy made right after this call would hold.
        expect(values(s).at(-1)).toBe(String(value));
        expect(values(s)).toHaveLength(i + 1);
      }

      s.expectDown();
    },
  );
});

describe("wrapper bookkeeping of the real write and set", () => {
  const params = (...entries: object[]): object => ({
    op: "write",
    params: entries,
  });
  const kept = (s: Setup): unknown[] =>
    JSON.parse(
      String(s.rig.run("JSON.stringify([...sentParams.values()])")),
    ) as unknown[];

  it("records a write by display text, saved and learned from", () => {
    const s = setup({ lateMs: 0 }, true);

    s.send(params({ name: "P", text: "-6 dB", number: -6 }));
    s.finish();

    expect(values(s)).toStrictEqual(["0.75"]);
    expect(kept(s)).toStrictEqual([
      expect.objectContaining({ index: 1, old: 0.1, value: 0.75 }),
    ]);
    expect(s.tries()).toBe(1);
    expect(s.plugin.value).toBe(0.75);
  });

  it("records a write by number alone", () => {
    const s = setup({ lateMs: 0 }, true);

    s.send(params({ name: "P", number: -6 }));
    s.finish();

    expect(values(s)).toStrictEqual(["0.75"]);
    expect(kept(s)).toHaveLength(1);
  });

  it("records only the entry that wins when another supersedes it", () => {
    const s = setup({ lateMs: 0 }, true);

    s.send(
      params(
        { name: "P", text: "-18 dB", number: -18 },
        { name: "P", text: "-6 dB", number: -6 },
      ),
    );
    s.finish();

    expect(kept(s)).toStrictEqual([expect.objectContaining({ value: 0.75 })]);
    expect(values(s)).toStrictEqual(["0.75"]);
    expect(s.replies()[0]).toStrictEqual(
      expect.objectContaining({
        params: [expect.objectContaining({ superseded: 1 }), expect.anything()],
      }),
    );
  });

  it("keeps the order a set sent its params in, a repeated one last", () => {
    const s = setup({ lateMs: 0 }, true);

    s.send({
      op: "set",
      params: [
        { index: 1, value: 0.5 },
        { index: 2, value: 0.6 },
        { index: 1, value: 0.7 },
      ],
    });
    s.finish();

    expect(
      kept(s).map((entry) => (entry as { index: number }).index),
    ).toStrictEqual([2, 1]);
  });

  it("records a set with the value it held before, and doesn't learn from it", () => {
    const s = setup({ lateMs: 0 }, true);

    s.send({ op: "set", params: [{ index: 1, value: 0.5 }] });
    s.finish();

    expect(kept(s)).toStrictEqual([
      { index: 1, old: 0.1, value: 0.5, steps: null, shown: true },
    ]);
    expect(values(s)).toStrictEqual(["0.5"]);
    expect(s.tries()).toBe(0);
  });
});
