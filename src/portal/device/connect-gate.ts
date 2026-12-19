// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { withinTimeout } from "../setup/setup-deadline.ts";

/** What the gate needs from the bridge */
export interface ConnectGateHooks {
  /** Whether the client is connected */
  connected: () => boolean;
  /** Connect, giving up after `limitMs`. One at a time: the gate sees to that. */
  connect: (limitMs: number) => Promise<void>;
  /** Close the client being connected, so its connect fails at once */
  closeClient: () => Promise<void>;
  /** How long a call with no limit of its own waits */
  callWaitMs: () => number;
  /** How long a connect no call is waiting on may run */
  backgroundMs: number;
}

// Less time than this isn't worth a connect: it would most likely fail, and a
// failed connect resets the client.
const MIN_CONNECT_MS = 50;

// A connect ends a moment past its limit, once its client is closed. A setup
// call stops waiting this long after its limit, in case close() hangs.
const CLOSE_GRACE_MS = 100;

/** The connect in flight, and how many callers are still waiting on it */
interface Connect {
  promise: Promise<void>;
  waiting: number;
}

/**
 * Lets one connect run at a time and decides who waits for it how long.
 *
 * A call with no limit of its own (tool calls, tools/list) waits `callWaitMs`
 * and then leaves. The connect goes on for `backgroundMs`, so a slow device is
 * connected for the next call. The slot is cleared when the connect ends, not
 * when a caller leaves, so a second connect never starts beside a live one.
 *
 * A caller with a limit (setup calls) joins a connect someone is still waiting
 * on, and tries again with what is left if it fails. A connect nobody waits on
 * would eat its time, so it closes that one and starts its own, ended by its
 * limit. It never waits much past its limit.
 */
export class ConnectGate {
  private current: Connect | null = null;
  private readonly hooks: ConnectGateHooks;

  constructor(hooks: ConnectGateHooks) {
    this.hooks = hooks;
  }

  /**
   * Connect, or join the connect in flight.
   * @param timeoutMs - The caller's limit; unset for none
   * @returns Resolves once connected; throws when the connect fails or the
   *   caller's wait runs out
   */
  async run(timeoutMs?: number): Promise<void> {
    const current = this.current;

    if (timeoutMs == null) {
      return await this._wait(
        current ?? this._start(this.hooks.backgroundMs),
        this.hooks.callWaitMs(),
      );
    }

    // A connect nobody waits on would eat this caller's time: replace it.
    if (current == null || current.waiting === 0) {
      return await this._wait(
        this._start(timeoutMs, current),
        timeoutMs + CLOSE_GRACE_MS,
      );
    }

    // Others wait on it: join it rather than close it under them.
    const started = Date.now();

    try {
      return await this._wait(current, timeoutMs);
    } catch (error) {
      // It began before this caller came, so once it has ended, try again
      // with what is left. Still in the slot means it still runs.
      const left = timeoutMs - (Date.now() - started);

      if (left < MIN_CONNECT_MS || this.current === current) {
        throw error;
      }

      return await this.run(left);
    }
  }

  private _start(limitMs: number, replacing?: Connect | null): Connect {
    const promise =
      replacing == null
        ? this.hooks.connect(limitMs)
        : this._replace(replacing, limitMs);
    const connect = { promise, waiting: 0 };

    const done = (): void => {
      if (this.current === connect) {
        this.current = null;
      }
    };

    this.current = connect;
    promise.then(done, done);

    return connect;
  }

  private async _wait(connect: Connect, limitMs?: number): Promise<void> {
    connect.waiting++;

    try {
      await withinTimeout(connect.promise, limitMs);
    } finally {
      connect.waiting--;
    }
  }

  // Closing the client fails its connect at once. Don't wait on close(): it
  // can hang, and a connect still retiring an older client has no client of its
  // own to close.
  private async _replace(old: Connect, limitMs: number): Promise<void> {
    const started = Date.now();

    void Promise.resolve()
      .then(() => this.hooks.closeClient())
      .catch(() => {});

    try {
      await withinTimeout(
        old.promise.catch(() => {}),
        limitMs,
      );
    } catch (error) {
      // Still running: it keeps the slot, so two never run at once.
      this.current = old;
      throw error;
    }

    if (this.hooks.connected()) {
      return;
    }

    // Closing shares the caller's limit, it doesn't add to it.
    const left = limitMs - (Date.now() - started);

    if (left < MIN_CONNECT_MS) {
      throw new Error(`Timed out after ${limitMs} ms`);
    }

    await this.hooks.connect(left);
  }
}
