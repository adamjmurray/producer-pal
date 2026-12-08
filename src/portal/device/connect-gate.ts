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

/**
 * Lets one connect run at a time and decides who waits for it how long.
 *
 * A call with no limit of its own (tool calls, tools/list) waits `callWaitMs`
 * and then leaves. The connect it began goes on for `backgroundMs`, so a slow
 * device is connected for the next call. Cleared when the connect ends, not
 * when a caller leaves, so a second connect never starts beside a live one.
 * A caller with a limit (setup calls) sets the connect's own limit instead, and
 * replaces a connect left running in the background, which would eat its time.
 */
export class ConnectGate {
  private connecting: Promise<void> | null = null;
  private inBackground = false;
  private readonly hooks: ConnectGateHooks;

  constructor(hooks: ConnectGateHooks) {
    this.hooks = hooks;
  }

  /**
   * Connect, or join the connect in flight.
   * @param timeoutMs - A limit that ends the connect itself; unset for none
   * @returns Resolves once connected; throws when the connect fails or the
   *   caller's wait runs out
   */
  async run(timeoutMs?: number): Promise<void> {
    let waitMs = timeoutMs;

    if (timeoutMs != null && this.connecting && this.inBackground) {
      const started = Date.now();

      await this._abort(this.connecting, timeoutMs);

      if (this.hooks.connected()) {
        return;
      }

      // The abort shares the caller's limit, it doesn't add to it.
      waitMs = Math.max(1, timeoutMs - (Date.now() - started));
    }

    const joining = this.connecting != null;

    this.connecting ??= this._start(timeoutMs);

    // Whoever starts a limited connect waits it out: its limit ends it. Anyone
    // else stops waiting at their own limit; the connect keeps its own.
    if (!joining && timeoutMs != null) {
      return await this.connecting;
    }

    return await withinTimeout(
      this.connecting,
      waitMs ?? this.hooks.callWaitMs(),
    );
  }

  private _start(timeoutMs?: number): Promise<void> {
    const connecting = this.hooks.connect(timeoutMs ?? this.hooks.backgroundMs);

    const done = (): void => {
      if (this.connecting === connecting) {
        this.connecting = null;
        this.inBackground = false;
      }
    };

    this.inBackground = timeoutMs == null;
    connecting.then(done, done);

    return connecting;
  }

  // Closing the client fails its initialize at once; the connect then cleans
  // up. A connect that has no client yet (retiring the old one) isn't stopped
  // by that, so the wait is capped.
  private async _abort(
    connecting: Promise<void>,
    limitMs: number,
  ): Promise<void> {
    await this.hooks.closeClient().catch(() => {});
    await withinTimeout(
      connecting.catch(() => {}),
      limitMs,
    ).catch(() => {});
  }
}
