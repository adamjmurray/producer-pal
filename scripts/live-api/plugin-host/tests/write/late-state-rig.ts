// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A wrapper over a plug-in whose state follows its param as a model says: the
// rig for the late-state tests.

import { expect } from "vitest";
import {
  blobState,
  blobStoredForm,
  loadWrapper,
  type Rig,
} from "../wrapper-test-helpers.ts";

export const START = 100_000;
export const STEP_MS = 5;
export const WAIT = 1500;

export interface Model {
  /** How late the state shows a change; a read sooner is old and sticks */
  lateMs: number;
  /** The state holds the time of the last send, in this many ms */
  stamp?: number;
  /** The state holds a count of changes, which moves at once */
  counter?: boolean;
  /** A read made too soon doesn't stick (default: it does) */
  sticks?: boolean;
  /** The same value sent again refreshes a stuck read, after this many ms */
  resendAfterMs?: number;
  /** Every send rewrites this many places of the state */
  noisy?: number;
  /** Every send makes the state longer */
  grows?: boolean;
  /** Each change draws its own lateMs and sticks (a seeded sequence) */
  draw?: () => { lateMs: number; sticks: boolean };
  /** The state's length follows the value */
  varies?: boolean;
  /** The state never shows the param */
  blind?: boolean;
  /** For 100 ms after a change the state holds something else too */
  transient?: boolean;
  /** The state has that field (idle), so switching `transient` keeps its length */
  transientField?: boolean;
}

/** A plug-in whose reported state follows its param as `Model` says */
class Plugin {
  value = 0.1;
  sends: [number, number][] = [];
  private old = 0.1;
  private writeAt = -Infinity;
  private stampAt: number;
  private count = 0;
  private stuck: string | null = null;
  private current: { lateMs: number; sticks: boolean | undefined };
  /** A state Live restored: what is read until the next send */
  private restored: string | null = null;

  constructor(
    private readonly now: () => number,
    public model: Model,
  ) {
    this.current = { lateMs: model.lateMs, sticks: model.sticks };
    this.stampAt = Math.floor(now() / (model.stamp ?? 1));
  }

  restore(state: string): void {
    this.restored = state;
  }

  send(index: number, value: number): void {
    const now = this.now();

    this.restored = null;
    this.sends.push([index, value]);

    if (value === this.value) {
      const after = this.model.resendAfterMs;

      if (after != null && now - this.writeAt >= after) {
        this.stuck = null;
      }
    } else {
      this.old = this.value;
      this.value = value;
      this.writeAt = now;
      this.stuck = null;
      this.count++;
      this.current = this.model.draw?.() ?? {
        lateMs: this.model.lateMs,
        sticks: this.model.sticks,
      };
    }

    this.stampAt = Math.floor(now / (this.model.stamp ?? 1));
  }

  read(): string {
    if (this.restored != null) {
      return this.restored;
    }

    if (this.stuck != null) {
      return this.stuck;
    }

    if (this.now() - this.writeAt < this.current.lateMs) {
      const old = this.shown(this.old);

      this.stuck = this.current.sticks === false ? null : old;

      return old;
    }

    return this.shown(this.value);
  }

  private shown(value: number): string {
    const { model } = this;
    const parts = [model.blind ? "v=0.1" : `v=${value}`];

    if (model.stamp != null) {
      parts.push(`ts=${this.stampAt}`);
    }

    if (model.varies) {
      parts.push("x".repeat(Math.round(value * 10)));
    }

    if (model.counter) {
      parts.push(`n=${this.count % 10}`);
    }

    if (model.noisy != null) {
      const letter = String.fromCharCode(97 + (this.sends.length % 26));

      parts.push(letter.repeat(model.noisy));
    }

    if (model.transient || model.transientField) {
      const recent = model.transient && this.now() - this.writeAt < 100;

      parts.push(`y=${recent ? 1 : 0}`);
    }

    if (model.grows) {
      parts.push("x".repeat(this.sends.length));
    }

    return blobState(parts.join(";"));
  }
}

interface Entry {
  index: number;
  value: number;
  old: number;
  steps: number | null;
  shown?: boolean;
}

interface Reply {
  success: boolean;
  stateError?: string;
  error?: string;
}

/** A wrapper over a plug-in that follows its param as the model says */
export function setup(
  model: Model,
  real = false,
  globals: Record<string, unknown> = {},
) {
  const time = { now: START };
  const clock = (): number => time.now;
  const plugin = new Plugin(clock, model);
  const held: { rig?: Rig } = {};
  const rig: Rig = loadWrapper(
    "Plug",
    (...args) => {
      if (typeof args[1] === "number") {
        plugin.send(args[1], args[2] as number);
      } else if (args[1] === "get" && real) {
        // A param's display, so a search for "-6 dB" can find its value.
        const shown = `${(plugin.value * 72 - 60).toFixed(2)} dB`;

        held.rig?.run(`pval(${String(args[2])}, ${plugin.value}, "${shown}")`);
      }
    },
    undefined,
    { clockNow: clock, ...globals },
  );

  held.rig = rig;

  rig.run("Date.now = () => clockNow();");
  Object.defineProperty(rig.mirror, "state", {
    get: () => plugin.read(),
    set: (state: string) => {
      plugin.restore(state);
    },
  });
  rig.stored.state = blobStoredForm("v=0.1");
  rig.run(`
    makeRestorer();
    lastSaved = readState();
    ownDeviceId = () => "1";
    globalThis.replies = [];
    reply = (id, payload) => replies.push(payload);
    globalThis.live = [];
    globalThis.RealTask = Task;
    Task = class extends RealTask {
      repeat() { live.push(this); }
      cancel() { super.cancel(); const i = live.indexOf(this); if (i >= 0) live.splice(i, 1); }
    };
    ${real ? 'pname("P", "Q");' : ""}
    if (!${real}) handle = (req) => {
      for (const e of req.entries ?? []) {
        outlet(0, e.index, e.value);
        sentParams.set(e.index, e);
        lastWriter.set(e.index, writeSeq);
      }
      return { params: (req.entries ?? []).map((e) => ({ ok: true, index: e.index })), sent: (req.entries ?? []).length > 0 ? [1] : (req.sent ?? []) };
    };
  `);

  let ids = 0;

  /** Send a request without waiting for its reply */
  const start = (
    value: number,
    op = "write",
    extra: Partial<Entry> = {},
  ): void => {
    const entry = {
      index: 1,
      value,
      old: plugin.value,
      steps: 50,
      ...extra,
    };
    const req = { deviceId: "1", op, entries: [entry] };

    rig.run(`request(${++ids}, ${JSON.stringify(JSON.stringify(req))})`);
  };

  /** Send any request without waiting for its reply */
  const send = (req: object): void => {
    rig.run(
      `request(${++ids}, ${JSON.stringify(JSON.stringify({ deviceId: "1", ...req }))})`,
    );
  };

  /** Advance the clock by one step, running every wait that is due */
  const tick = (): void => {
    time.now += STEP_MS;
    rig.run("for (const task of [...live]) task.fn();");
  };

  /** Run until every request has replied; returns the ms it took */
  const finish = (onTick: () => void = () => {}): number => {
    const begun = time.now;

    for (let i = 0; i < 3000 && rig.run("busy") !== 0; i++) {
      onTick();
      tick();
    }

    return time.now - begun;
  };

  /** One request, run to its reply; returns the ms it took */
  const write = (
    value: number,
    op = "write",
    extra: Partial<Entry> = {},
  ): number => {
    start(value, op, extra);

    return finish();
  };

  return {
    rig,
    plugin,
    time,
    start,
    send,
    finish,
    write,
    replies: (): Reply[] =>
      JSON.parse(String(rig.run("JSON.stringify(replies)"))) as Reply[],
    late: () => rig.run("lateState()"),
    tries: () => rig.run("lag.tries"),
    saved: (...values: number[]): string[] =>
      values.map((value) => blobStoredForm(`v=${value}`)),
    expectDown: (): void => {
      expect(rig.run("busy")).toBe(0);
      expect(rig.run("holding")).toBe(0);
    },
  };
}

export type Setup = ReturnType<typeof setup>;

// What the saved blobs read as, ignoring the extra fields a model adds.
export const values = (s: Setup): string[] =>
  s.rig.writes.map((write) => /v=([\d.]+)/.exec(write)?.[1] ?? "?");
