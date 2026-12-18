// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A `write` to a param a slot drives also moves the slot's dial, through its
// Live parameter, so Live overrides the slot's automation.

import { describe, expect, it } from "vitest";
import { setup, values } from "./late-state-rig.ts";

/** What the fake Live knows of one dial */
interface Dial {
  name: string;
  /** automation_state */
  state: number;
  value: number;
  /** Make set() throw */
  fails?: boolean;
  /** Make set() do nothing, as Live's does when it can't set a parameter */
  silent?: boolean;
}

interface FakeLive {
  /** The device's parameters in Live's order, "Device On" first */
  dials: Dial[];
  /** Each value set, as [param, value, what the plug-in held at the time] */
  sets: [number, unknown, number][];
  /** Each parameter read, by path */
  reads: string[];
}

/**
 * @param pluginValue - What the plug-in holds now
 * @param sendToPlugin - Called when a dial sends its value on, as its speedlim does
 * @param dials - The slot dials, in Live's order after "Device On"
 * @returns The Live API's side of the rig, and the LiveAPI class
 */
function fakeLive(
  pluginValue: () => number,
  sendToPlugin: (slot: number, value: number) => void,
  dials: Omit<Dial, "name">[],
): { live: FakeLive; globals: Record<string, unknown> } {
  const live: FakeLive = {
    dials: [
      { name: "Device On", state: 0, value: 1 },
      ...dials.map((dial, i) => ({
        ...dial,
        name: `Slot ${String(i + 1).padStart(3, "0")}`,
      })),
    ],
    sets: [],
    reads: [],
  };

  class LiveAPI {
    constructor(public path?: unknown) {}

    goto(path: string): void {
      this.path = path;
    }

    // Live answers id 0 for a path that holds nothing.
    get id(): string {
      const at = /parameters (\d+)$/.exec(String(this.path))?.[1];

      return at != null && live.dials[Number(at)] == null ? "0" : "1";
    }

    getcount(): number {
      return live.dials.length;
    }

    get(prop: string): unknown[] {
      const dial = this.dial();

      if (dial == null) {
        return ["Plug"];
      }

      live.reads.push(`${String(this.path)} ${prop}`);

      if (prop === "name") {
        return [dial.name];
      }

      return [prop === "value" ? dial.value : dial.state];
    }

    set(prop: string, value: unknown): void {
      const dial = this.dial();

      if (prop !== "value" || dial == null || dial.fails) {
        throw new Error("set failed");
      }

      if (dial.silent) {
        return;
      }

      const slot = live.dials.indexOf(dial);

      live.sets.push([slot, value, pluginValue()]);
      dial.value = Number(value);
      sendToPlugin(slot, Number(value));
    }

    private dial(): Dial | undefined {
      const match = /parameters (\d+)$/.exec(String(this.path));

      return match == null ? undefined : live.dials[Number(match[1])];
    }
  }

  return { live, globals: { LiveAPI } };
}

/**
 * A real-write wrapper over a plug-in with params P (1) and Q (2), where the
 * slots map as `map` says.
 * @param dials - The slot dials, from Slot 001
 * @param map - Slot number -> the param index it drives
 * @param lateMs - How late the plug-in's state shows a change
 * @param sticks - Whether a read made too soon sticks
 * @returns The rig and the fake Live
 */
function slotted(
  dials: Omit<Dial, "name">[],
  map: Record<number, number>,
  lateMs = 0,
  sticks = true,
): ReturnType<typeof setup> & { live: FakeLive } {
  const holder = {
    value: () => 0,
    send: (_slot: number, _value: number) => {},
  };
  const { live, globals } = fakeLive(
    () => holder.value(),
    (slot, value) => holder.send(slot, value),
    dials,
  );
  const s = setup({ lateMs, sticks }, true, globals);
  const entries = Object.entries(map).map(
    ([slot, index]) => `"${slot}": { index: ${index} }`,
  );

  holder.value = () => s.plugin.value;

  holder.send = (slot, value) => {
    const index = map[slot];

    // The patch's dial holds it too: the wrapper compares echoes with it.
    s.rig.dials[`slotdial${slot}`] = value;

    if (index != null) {
      s.plugin.send(index, value);
    }
  };

  s.rig.run(`slotCache = { at: 1e12, map: { ${entries.join(", ")} } };`);
  s.rig.run("routeSlots(slotCache.map);");

  return { ...s, live };
}

const WRITE = {
  op: "write",
  params: [{ name: "P", text: "-6 dB", number: -6 }],
};

/**
 * @param s - The rig
 * @returns The wrapper's entry for the one param written
 */
function entry(s: ReturnType<typeof setup>): Record<string, unknown> {
  const [reply] = s.replies() as unknown as {
    params: Record<string, unknown>[];
  }[];

  return reply?.params[0] as Record<string, unknown>;
}

describe("wrapper write to a param a slot drives", () => {
  it.each([
    ["has automation, and says it overrode it", 1, true],
    ["has no automation, and says nothing", 0, false],
    ["is already overridden, and says nothing", 2, false],
  ])("moves a dial that %s", (_name, state, overrode) => {
    const s = slotted([{ state, value: 0.2 }], { 1: 1 });

    s.send(WRITE);
    s.finish();

    // Parameter 1 is Slot 001: Device On comes first. The plug-in held the
    // value already.
    expect(s.live.sets).toStrictEqual([[1, 0.75, 0.75]]);
    expect(s.plugin.value).toBe(0.75);
    expect(entry(s)).toStrictEqual(expect.objectContaining({ ok: true }));
    expect("overrode" in entry(s)).toBe(overrode);
    expect(entry(s)).not.toHaveProperty("unmoved");
  });

  it("leaves a dial that already holds the value, which overrides nothing", () => {
    const s = slotted([{ state: 1, value: 0.75 }], { 1: 1 });

    s.send(WRITE);
    s.finish();

    expect(s.live.sets).toStrictEqual([]);
    expect(entry(s)).not.toHaveProperty("overrode");
    expect(entry(s)).toStrictEqual(expect.objectContaining({ ok: true }));
  });

  it("moves every slot that drives the param, and none that drives another", () => {
    const s = slotted(
      [
        { state: 0, value: 0.2 },
        { state: 1, value: 0.3 },
        { state: 1, value: 0.4 },
      ],
      { 1: 1, 2: 1, 3: 2 },
    );

    s.send(WRITE);
    s.finish();

    expect(s.live.sets.map(([param]) => param)).toStrictEqual([1, 2]);
    expect(entry(s)).toStrictEqual(
      expect.objectContaining({ ok: true, overrode: true }),
    );
  });

  it("touches no dial when no slot drives the param", () => {
    const s = slotted([{ state: 1, value: 0.2 }], { 1: 2 });

    s.send(WRITE);
    s.finish();

    expect(s.live.sets).toStrictEqual([]);
    expect(s.live.reads).toStrictEqual([]);
    expect(entry(s)).toStrictEqual(expect.objectContaining({ ok: true }));
    expect(entry(s)).not.toHaveProperty("overrode");
  });

  it("reports a dial that won't move, still writes, and moves the others", () => {
    const s = slotted(
      [
        { state: 1, value: 0.2, fails: true },
        { state: 1, value: 0.3 },
      ],
      { 1: 1, 2: 1 },
    );

    s.send(WRITE);
    s.finish();

    expect(s.plugin.value).toBe(0.75);
    expect(s.live.sets.map(([param]) => param)).toStrictEqual([2]);
    expect(entry(s)).toStrictEqual(
      expect.objectContaining({ ok: true, overrode: true, unmoved: [1] }),
    );
    expect(values(s)).toStrictEqual(["0.75"]);
  });

  it("reports a dial whose set doesn't take, which doesn't throw", () => {
    const s = slotted([{ state: 1, value: 0.2, silent: true }], { 1: 1 });

    s.send(WRITE);
    s.finish();

    expect(s.plugin.value).toBe(0.75);
    expect(entry(s)).toStrictEqual(
      expect.objectContaining({ ok: true, unmoved: [1] }),
    );
    expect(entry(s)).not.toHaveProperty("overrode");
  });

  it("reports a slot whose dial Live doesn't list", () => {
    const s = slotted([{ state: 1, value: 0.2 }], { 1: 1, 2: 1 });

    s.send(WRITE);
    s.finish();

    expect(entry(s)).toStrictEqual(
      expect.objectContaining({ ok: true, overrode: true, unmoved: [2] }),
    );
  });

  it("looks the dials up again when the list it cached was cut short", () => {
    const s = slotted([{ state: 1, value: 0.2 }], { 1: 1 });

    s.rig.run("paramIndexes = new Map([['Device On', 0]]);");
    s.send(WRITE);
    s.finish();

    expect(entry(s)).toStrictEqual(
      expect.objectContaining({ ok: true, overrode: true }),
    );
  });

  it("never sets a parameter that isn't the slot's dial, even from a stale list", () => {
    const s = slotted([{ state: 1, value: 0.2 }], { 1: 1 });

    // Slot 001 cached as the Device On parameter.
    s.rig.run("paramIndexes = new Map([['Slot 001', 0]]);");
    s.send(WRITE);
    s.finish();

    expect(s.live.sets.map(([param]) => param)).toStrictEqual([1]);
    expect(entry(s)).toStrictEqual(
      expect.objectContaining({ ok: true, overrode: true }),
    );
  });

  it("writes and says nothing when the slots can't be read", () => {
    const s = slotted([{ state: 1, value: 0.2 }], { 1: 1 });

    s.rig.run(
      "slotCache = null; storedSlots = () => { throw new Error('x'); };",
    );
    s.send(WRITE);
    s.finish();

    expect(s.plugin.value).toBe(0.75);
    expect(s.live.sets).toStrictEqual([]);
    expect(entry(s)).toStrictEqual(expect.objectContaining({ ok: true }));
    expect(entry(s)).not.toHaveProperty("unmoved");
  });

  it("leaves the dials alone for a `set`", () => {
    const s = slotted([{ state: 1, value: 0.2 }], { 1: 1 });

    s.send({ op: "set", params: [{ index: 1, value: 0.5 }] });
    s.finish();

    expect(s.live.sets).toStrictEqual([]);
  });
});

describe("wrapper write to a slot's param, saved", () => {
  it("saves the written value while Live plays, and sends the plug-in only the dial's send more than for a free param", () => {
    const run = (map: Record<number, number>) => {
      const s = slotted([{ state: 1, value: 0.2 }], map);

      s.rig.run("playing = true;");
      s.send(WRITE);
      s.finish();

      expect(values(s)).toStrictEqual(["0.75"]);
      s.expectDown();

      return s.plugin.sends;
    };

    const free = run({ 1: 2 });
    const driven = run({ 1: 1 });

    // No resend and no nudge for a slot's param: only the dial's own send.
    expect(driven).toHaveLength(free.length + 1);
    expect(driven.at(-1)).toStrictEqual([1, 0.75]);
  });

  it("saves it for a plug-in that shows a write late, after the wait", () => {
    const s = slotted([{ state: 1, value: 0.2 }], { 1: 1 }, 400);

    s.rig.run("playing = true;");
    s.send(WRITE);

    const ms = s.finish();

    // The dial moved at write time, before the 1.5 s wait that ends in the save.
    expect(s.live.sets).toStrictEqual([[1, 0.75, 0.75]]);
    expect(ms).toBeGreaterThanOrEqual(1500);
    expect(values(s)).toStrictEqual(["0.75"]);
    s.expectDown();
  });
});

describe("wrapper late echo of a write to a slot's param", () => {
  it("saves it as an edit while stopped, though the dial now matches", () => {
    // The state shows the write 3 s late; the write's read is of the old one.
    const s = slotted([{ state: 0, value: 0.2 }], { 1: 1 }, 3000, false);

    s.send(WRITE);
    s.finish();

    // The write's last read was stale, and a slot's param isn't resent.
    expect(values(s)).not.toContain("0.75");

    // The plug-in's state now shows the write, and it echoes.
    s.time.now += 4000;
    s.rig.run('pval(1, 0.75, "-6.00 dB")');

    expect(s.rig.run("edited")).toBe(true);

    s.rig.run("flushEdit()");

    expect(values(s).at(-1)).toBe("0.75");
  });

  it("saves nothing and sends nothing for the dial's own echo of a write that was saved", () => {
    const s = slotted([{ state: 1, value: 0.2 }], { 1: 1 });

    s.send(WRITE);
    s.finish();

    const writes = s.rig.writes.length;
    const sends = s.plugin.sends.length;

    s.time.now += 30;
    s.rig.run('pval(1, 0.75, "-6.00 dB")');
    s.rig.run("flushEdit()");

    expect(s.rig.writes).toHaveLength(writes);
    expect(s.plugin.sends).toHaveLength(sends);
  });

  it("saves a late echo for a dial that already held the value", () => {
    const s = slotted([{ state: 0, value: 0.75 }], { 1: 1 }, 3000, false);

    s.rig.dials.slotdial1 = 0.75;
    s.send(WRITE);
    s.finish();

    expect(s.live.sets).toStrictEqual([]);

    s.time.now += 4000;
    s.rig.run('pval(1, 0.75, "-6.00 dB")');
    s.rig.run("flushEdit()");

    expect(values(s).at(-1)).toBe("0.75");
  });

  it("is a slot write, as before, while Live plays or once it is old", () => {
    const s = slotted([{ state: 0, value: 0.2 }], { 1: 1 });

    s.send(WRITE);
    s.finish();
    s.rig.run("playing = true;");
    s.rig.run('pval(1, 0.75, "-6.00 dB")');
    expect(s.rig.run("edited")).toBe(false);

    s.rig.run("playing = false; stoppedAt = 0;");
    s.time.now += 20000;
    s.rig.run('pval(1, 0.75, "-6.00 dB")');
    expect(s.rig.run("edited")).toBe(false);
  });
});

describe("wrapper write that moves a slot's dial, saved after the dial's send", () => {
  // Serum 2 echoes a value sent as 0.75 like this, and its state changes again.
  const ECHO = 0.75000012;

  /**
   * Writes, and 10 ms after the dial moved the plug-in takes the dial's send
   * and its state changes once more. Then the next poll comes.
   * @param s - The rig
   * @returns The ms the write took to reply
   */
  function writeWithEcho(s: ReturnType<typeof slotted>): number {
    const movedAt = s.time.now;
    let echoed = false;

    const echo = (): void => {
      if (echoed || s.time.now - movedAt < 10) {
        return;
      }

      echoed = true;
      s.plugin.send(1, ECHO);
    };

    s.send(WRITE);

    const ms = s.finish(echo);

    s.time.now = Math.max(s.time.now, movedAt + 10);
    echo();
    s.time.now += 2500;
    s.rig.run("pollState()");

    return ms;
  }

  it("on time: replies only once the dial's send has landed, and saves once", () => {
    const s = slotted([{ state: 0, value: 0.2 }], { 1: 1 });

    s.rig.run("lateState(); lag.late = false;");

    const ms = writeWithEcho(s);

    expect(values(s)).toStrictEqual([String(ECHO)]);
    expect(ms).toBeGreaterThanOrEqual(100);
    s.expectDown();
  });

  it("not known on time: the slow wait saves once too", () => {
    const s = slotted([{ state: 0, value: 0.2 }], { 1: 1 });

    const ms = writeWithEcho(s);

    expect(ms).toBeGreaterThanOrEqual(1500);
    expect(values(s)).toStrictEqual([String(ECHO)]);
    s.expectDown();
  });

  it("doesn't ask a wait that has ended again while another write's dial settles", () => {
    // Late enough that the first write's change shows only after the second.
    const s = slotted([{ state: 0, value: 0.2 }], { 1: 1 }, 200, false);

    s.rig.run(`
      lateState(); lag.late = false;
      globalThis.repliedAt = new Map();
      const replyNow = reply;
      reply = (id, payload) => { repliedAt.set(id, Date.now()); replyNow(id, payload); };
    `);

    const start = s.time.now;

    // Request 1, to a param no slot drives.
    s.send({ op: "set", params: [{ index: 2, value: 0.5 }] });
    s.finish(() => {
      const at = s.time.now - start;

      // A write that moves the dial, while the first still waits.
      if (at === 170) {
        s.send(WRITE);
      }

      // The dial's send changes the state, past the first wait's cap.
      if (at === 255) {
        s.plugin.send(1, ECHO);
      }
    });

    // Asked again, the first wait would see that change and demote the
    // plug-in, then wait 1.5 s more.
    expect(Number(s.rig.run("repliedAt.get(1)")) - start).toBeLessThan(300);
    expect(s.late()).toBe(false);
    s.expectDown();
  });

  it("doesn't wait for a param no slot drives", () => {
    const s = slotted([{ state: 0, value: 0.2 }], { 1: 2 });

    s.rig.run("lateState(); lag.late = false;");
    s.send(WRITE);

    expect(s.finish()).toBeLessThan(50);
    expect(s.live.sets).toStrictEqual([]);
    expect(values(s)).toStrictEqual(["0.75"]);
    s.expectDown();
  });
});
