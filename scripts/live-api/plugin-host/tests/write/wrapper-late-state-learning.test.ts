// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A write to a plug-in whose state shows it late: until the plug-in is known to
// be on time, a write waits before its first read. One `write` can learn it.

import { describe, expect, it } from "vitest";
import { setup, values, WAIT, START } from "./late-state-rig.ts";

describe("wrapper write to a plug-in not known to be on time", () => {
  it("waits before its first read, then saves the written value", () => {
    const s = setup({ lateMs: 250, resendAfterMs: 250 });

    s.rig.run(
      "globalThis.reads = []; globalThis.RealRead = readState; readState = () => { reads.push(Date.now()); return RealRead(); };",
    );

    const took = s.write(0.5);
    const reads = s.rig.run("reads") as number[];

    // The request's read before the write, then none until the wait is over.
    expect(reads[0]).toBe(START);
    expect(reads[1]! - START).toBeGreaterThanOrEqual(WAIT);
    expect(took).toBeGreaterThanOrEqual(WAIT);
    expect(values(s)).toStrictEqual(["0.5"]);
    expect(s.replies()).toHaveLength(1);
    expect(s.replies()[0]?.success).toBe(true);
    s.expectDown();
  });

  it("waits the same for set and raw, with no retry or nudge", () => {
    const s = setup({ lateMs: 250 });

    const took = s.write(0.5, "set");

    expect(took).toBeGreaterThanOrEqual(WAIT);
    expect(took).toBeLessThan(WAIT + 50);
    expect(values(s)).toStrictEqual(["0.5"]);
    expect(s.plugin.sends).toStrictEqual([[1, 0.5]]);
    expect(s.write(0.7, "raw")).toBeLessThan(WAIT + 50);
    expect(s.tries()).toBe(0);
  });

  it("sends a write again once, through the old value, when the read is still old", () => {
    // Still old at 1.5 s. The same value sent again wouldn't help every
    // plug-in; a real change restarts it.
    const queue = [{ lateMs: 1600, sticks: true }];
    const s = setup({
      lateMs: 0,
      draw: () => queue.shift() ?? { lateMs: 100, sticks: true },
    });

    const took = s.write(0.5);

    expect(values(s)).toStrictEqual(["0.5"]);
    expect(took).toBeGreaterThanOrEqual(2 * WAIT);
    expect(s.plugin.sends.slice(0, 3)).toStrictEqual([
      [1, 0.5],
      [1, 0.1],
      [1, 0.5],
    ]);
    s.expectDown();
  });

  it("retries a write that never shows once, not in a loop", () => {
    const s = setup({ lateMs: 0, blind: true });

    const took = s.write(0.5);

    expect(took).toBeGreaterThanOrEqual(2 * WAIT);
    expect(took).toBeLessThan(2 * WAIT + 50);
    expect(s.plugin.sends).toStrictEqual([
      [1, 0.5],
      [1, 0.1],
      [1, 0.5],
    ]);
    expect(s.tries()).toBe(0);
    expect(s.late()).toBeNull();
    s.expectDown();
  });

  it("doesn't retry or learn from a write that moves nothing", () => {
    const s = setup({ lateMs: 0 });

    const took = s.write(0.1);

    expect(took).toBeGreaterThanOrEqual(WAIT);
    expect(took).toBeLessThan(WAIT + 50);
    expect(s.plugin.sends).toStrictEqual([[1, 0.1]]);
    expect(s.tries()).toBe(0);
    expect(s.late()).toBeNull();
    expect(s.rig.writes).toStrictEqual([]);
  });
});

describe("wrapper learning by nudging one param", () => {
  it("learns a plug-in that shows a write on time from two writes, and then is fast", () => {
    const s = setup({ lateMs: 0 });

    s.write(0.5);

    // The write, the old value, the new value again.
    expect(s.plugin.sends).toStrictEqual([
      [1, 0.5],
      [1, 0.1],
      [1, 0.5],
    ]);
    // One normal verdict isn't enough: still slow.
    expect(s.late()).toBeNull();
    expect(s.rig.run("lag.normals")).toBe(1);
    expect(s.write(0.7)).toBeGreaterThanOrEqual(WAIT);
    expect(s.late()).toBe(false);
    expect(values(s)).toStrictEqual(["0.5", "0.7"]);

    const took = s.write(0.9);

    expect(took).toBeLessThanOrEqual(20);
    expect(values(s)).toStrictEqual(["0.5", "0.7", "0.9"]);
    expect(s.plugin.sends.slice(6)).toStrictEqual([[1, 0.9]]);
    s.expectDown();
  });

  it("makes one save, so one undo step, per call", () => {
    const s = setup({ lateMs: 0 });

    s.write(0.5);

    expect(s.rig.writes).toHaveLength(1);

    s.write(0.7);

    expect(s.rig.writes).toHaveLength(2);
  });

  it("learns a late plug-in, which then keeps waiting", () => {
    const s = setup({ lateMs: 250, resendAfterMs: 250 });

    s.write(0.5);

    expect(s.late()).toBe(true);
    expect(values(s)).toStrictEqual(["0.5"]);

    const took = s.write(0.7);

    expect(took).toBeGreaterThanOrEqual(WAIT);
    expect(values(s)).toStrictEqual(["0.5", "0.7"]);
  });

  it("learns a late plug-in that holds a timestamp", () => {
    const s = setup({ lateMs: 250, resendAfterMs: 250, stamp: 1 });

    s.write(0.5);

    expect(s.late()).toBe(true);
    expect(values(s)).toStrictEqual(["0.5"]);
  });

  it("saves every write right to a plug-in whose state moves early in a counter only", () => {
    // Atoms: the counter moves at once, the value late, and sending the same
    // value again does nothing; a real change does.
    const s = setup({ lateMs: 250, counter: true });

    s.write(0.5);
    s.write(0.7);
    s.write(0.3);

    expect(values(s)).toStrictEqual(["0.5", "0.7", "0.3"]);
    expect(s.late()).not.toBe(false);
    s.expectDown();
  });

  it("learns a plug-in with a millisecond timestamp as on time, and is fast with it", () => {
    const s = setup({ lateMs: 0, stamp: 1 });

    s.write(0.5);
    s.write(0.7);

    expect(s.late()).toBe(false);

    // The timestamp moves at once; the wait is for the value.
    expect(s.write(0.9)).toBeLessThanOrEqual(20);
    expect(values(s)).toStrictEqual(["0.5", "0.7", "0.9"]);
  });

  it.each([
    [60, undefined],
    [60, 1],
    [200, undefined],
    [200, 1],
    [30, undefined],
  ])(
    "learns a plug-in fresh only after %i ms (timestamp %s) as late, whether or not the early read is fresh",
    (lateMs, stamp) => {
      // SWAM: the early read is the old value, or fresh but too late to trust.
      for (const sticks of [true, false]) {
        const s = setup({ lateMs, stamp, sticks });

        s.write(0.5);
        s.write(0.7);

        expect(s.late()).toBe(true);
        expect(values(s)).toStrictEqual(["0.5", "0.7"]);
      }
    },
  );

  it("learns a plug-in that shows a change within 25 ms as on time", () => {
    const s = setup({ lateMs: 20, sticks: false });

    s.write(0.5);
    s.write(0.7);

    expect(s.late()).toBe(false);
  });

  it("learns a one-second timestamp as on time, not late", () => {
    const s = setup({ lateMs: 0, stamp: 1000 });

    s.write(0.5);
    s.write(0.7);

    expect(s.late()).toBe(false);
  });

  it.each([
    ["the early read shows something else", { transient: true }],
    ["its state changes length", { grows: true }],
    ["its state changes in many places", { noisy: 100 }],
  ])("leaves a plug-in unknown when %s", (_name, extra) => {
    const s = setup({ lateMs: 0, ...extra });

    s.write(0.5);

    expect(s.late()).toBeNull();
    expect(s.tries()).toBe(1);
    expect(values(s)).toStrictEqual(["0.5"]);
  });

  it("stops after four tries", () => {
    const s = setup({ lateMs: 0, noisy: 100 });

    for (const value of [0.5, 0.6, 0.7, 0.8]) {
      s.write(value);
    }

    const sends = s.plugin.sends.length;

    s.write(0.9);

    expect(s.tries()).toBe(4);
    expect(s.plugin.sends).toHaveLength(sends + 1);
    expect(values(s)).toStrictEqual(["0.5", "0.6", "0.7", "0.8", "0.9"]);
  });

  it("learns again after another plug-in is loaded", () => {
    const s = setup({ lateMs: 0 });

    s.write(0.5);
    s.rig.plug.current = "Other";

    expect(s.late()).toBeNull();
    expect(s.tries()).toBe(0);
  });

  it.each([
    ["a toggle", { steps: 2 }],
    ["a param a slot drives", { index: 5 }],
  ])("doesn't nudge %s", (_name, extra) => {
    const s = setup({ lateMs: 0 });

    s.rig.run("slotOfIndex.set(5, 1);");
    s.write(0.5, "write", extra);

    expect(s.plugin.sends).toHaveLength(1);
    expect(s.tries()).toBe(0);
    expect(s.late()).toBeNull();
  });

  it("doesn't learn while Live plays with a slot mapped", () => {
    const s = setup({ lateMs: 0 });

    s.rig.run("slotOfIndex.set(5, 1); playing = true;");
    s.write(0.5);

    expect(s.plugin.sends).toHaveLength(1);
    expect(s.tries()).toBe(0);
  });

  it("nudges the last param it sent, and only that one", () => {
    const s = setup({ lateMs: 0 });

    s.send({
      op: "write",
      entries: [
        { index: 3, value: 0.5, old: 0.1, steps: 50 },
        { index: 4, value: 0.6, old: 0.2, steps: 50 },
      ],
    });
    s.finish();

    // After the write's two sends: only param 4 is sent again, so param 3 is
    // not reset by an earlier one being sent after it.
    expect(s.plugin.sends.slice(2)).toStrictEqual([
      [4, 0.2],
      [4, 0.6],
    ]);
  });

  it("doesn't learn when the last param it sent can't be nudged", () => {
    // [preset, on]: nudging the preset would reset the toggle after it.
    const s = setup({ lateMs: 0 });

    s.send({
      op: "write",
      entries: [
        { index: 2, value: 0.5, old: 0.1, steps: 50 },
        { index: 3, value: 1, old: 0, steps: 2 },
      ],
    });
    s.finish();

    expect(s.plugin.sends).toHaveLength(2);
    expect(s.tries()).toBe(0);
    expect(s.late()).toBeNull();
  });

  it("doesn't learn when the last param it sent is one a slot drives", () => {
    const s = setup({ lateMs: 0 });

    s.rig.run("slotOfIndex.set(3, 1);");
    s.send({
      op: "write",
      entries: [
        { index: 2, value: 0.5, old: 0.1, steps: 50 },
        { index: 3, value: 0.6, old: 0.2, steps: 50 },
      ],
    });
    s.finish();

    expect(s.plugin.sends).toHaveLength(2);
    expect(s.tries()).toBe(0);
  });
});
