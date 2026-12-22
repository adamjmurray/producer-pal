// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConnectGate } from "../connect-gate.ts";

// A setup call (one with its own limit) replacing a connect left running in
// the background.
describe("ConnectGate, replacing a background connect", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /**
   * A gate whose first connect hangs until its client is closed, with a tool
   * call that has already left it running in the background.
   * @param closeClient - What closing the client does
   * @returns The gate, its connect hook and a switch for `connected()`
   */
  async function gateWithBackgroundConnect(
    closeClient: (failConnect: () => void) => Promise<void>,
  ): Promise<{
    gate: ConnectGate;
    connect: ReturnType<typeof vi.fn>;
    state: { connected: boolean };
  }> {
    const state = { connected: false };
    let failConnect = (): void => {};
    const connect = vi
      .fn<(limitMs: number) => Promise<void>>()
      .mockImplementationOnce(
        () =>
          new Promise((_resolve, reject) => {
            failConnect = () => reject(new Error("closed"));
          }),
      )
      .mockResolvedValue(undefined);
    const gate = new ConnectGate({
      connected: () => state.connected,
      connect,
      closeClient: () => closeClient(failConnect),
      callWaitMs: () => 100,
      backgroundMs: 45_000,
    });
    const toolCall = gate.run().catch((error: unknown) => error);

    await vi.advanceTimersByTimeAsync(100);
    expect(await toolCall).toBeInstanceOf(Error);

    return { gate, connect, state };
  }

  it("starts its own connect even when closing the old client fails", async () => {
    const { gate, connect } = await gateWithBackgroundConnect((failConnect) => {
      failConnect();

      return Promise.reject(new Error("close failed"));
    });

    await gate.run(5000);

    expect(connect).toHaveBeenCalledTimes(2);
    expect(connect).toHaveBeenLastCalledWith(5000);
  });

  it("gives its own connect only what the abort left of its limit", async () => {
    const { gate, connect } = await gateWithBackgroundConnect(
      (failConnect) =>
        new Promise((resolve) => {
          setTimeout(() => {
            failConnect();
            resolve();
          }, 2000);
        }),
    );
    const setupCall = gate.run(5000);

    await vi.advanceTimersByTimeAsync(2000);
    await setupCall;

    expect(connect).toHaveBeenLastCalledWith(3000);
  });

  it("stops waiting at its limit when closing the old client hangs", async () => {
    const { gate, connect } = await gateWithBackgroundConnect(
      () => new Promise<void>(() => {}),
    );
    const setupCall = gate.run(3000).catch((error: Error) => error.message);

    await vi.advanceTimersByTimeAsync(3001);

    expect(await setupCall).toContain("Timed out");
    expect(connect).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);

    // The old connect still runs, so it keeps the slot.
    const toolCall = gate.run().catch((error: Error) => error.message);

    await vi.advanceTimersByTimeAsync(100);

    expect(await toolCall).toContain("Timed out");
    expect(connect).toHaveBeenCalledTimes(1);
  });

  it("starts no second connect when the old one turns out connected", async () => {
    const { gate, connect, state } = await gateWithBackgroundConnect(
      (failConnect) => {
        state.connected = true;
        failConnect();

        return Promise.resolve();
      },
    );

    await gate.run(5000);

    expect(connect).toHaveBeenCalledTimes(1);
  });
});

describe("ConnectGate, when a connect ends", () => {
  it("leaves a newer connect in place", async () => {
    // A hook that asks the gate for a connect while its own is being made, so
    // a second connect takes the slot first.
    const ends: Array<() => void> = [];
    const connect = vi.fn(() => {
      if (connect.mock.calls.length === 1) {
        void gate.run().catch(() => {});
      }

      return new Promise<void>((resolve) => ends.push(resolve));
    });
    const gate: ConnectGate = new ConnectGate({
      connected: () => false,
      connect,
      closeClient: () => Promise.resolve(),
      callWaitMs: () => 1000,
      backgroundMs: 45_000,
    });
    const first = gate.run();

    expect(connect).toHaveBeenCalledTimes(2);

    ends[0]?.();
    await Promise.resolve();

    const later = gate.run();

    expect(connect).toHaveBeenCalledTimes(2);

    ends[1]?.();
    await Promise.all([first, later]);
  });
});

// A setup call arriving while a call with no limit is still waiting.
describe("ConnectGate, a setup call while others wait", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("joins the connect a call is waiting on instead of closing it", async () => {
    const { gate, connect, closeClient, ends } = gateWithManualConnects();
    const { toolCall, setupCall } = await joinAfter100Ms(gate);

    ends[0]?.resolve();

    expect(await toolCall).toBe("ok");
    expect(await setupCall).toBe("ok");
    expect(connect).toHaveBeenCalledTimes(1);
    expect(closeClient).not.toHaveBeenCalled();
  });

  it("tries its own connect with what is left when the joined one fails", async () => {
    const { gate, connect, ends } = gateWithManualConnects();
    const { toolCall, setupCall } = await joinAfter100Ms(gate);

    ends[0]?.reject(new Error("refused"));
    await vi.advanceTimersByTimeAsync(0);

    expect(await toolCall).toBe("refused");
    expect(connect).toHaveBeenLastCalledWith(4600);

    ends[1]?.resolve();

    expect(await setupCall).toBe("ok");
  });

  it("stops waiting at its own limit and leaves the connect to the call still waiting", async () => {
    const { gate, connect, ends } = gateWithManualConnects();
    const toolCall = outcome(gate.run());
    const setupCall = outcome(gate.run(1000));

    await vi.advanceTimersByTimeAsync(1000);

    expect(await setupCall).toContain("Timed out");

    ends[0]?.resolve();

    expect(await toolCall).toBe("ok");
    expect(connect).toHaveBeenCalledTimes(1);
  });

  it("keeps a joined connect after the calls leave, and ends its own wait by its limit", async () => {
    const { gate, connect, closeClient, ends } = gateWithManualConnects(1000);
    const toolCall = outcome(gate.run());

    await vi.advanceTimersByTimeAsync(100);

    const setupCall = outcome(gate.run(5000));

    await vi.advanceTimersByTimeAsync(900);
    expect(await toolCall).toContain("Timed out");

    // The first setup call still waits on it, so the next one joins too.
    const nextSetupCall = outcome(gate.run(2000));

    await vi.advanceTimersByTimeAsync(2000);
    expect(await nextSetupCall).toContain("Timed out");

    await vi.advanceTimersByTimeAsync(2100);
    expect(await setupCall).toContain("Timed out");
    expect(closeClient).not.toHaveBeenCalled();

    // Nobody waits on it now: a setup call replaces it.
    const lastSetupCall = outcome(gate.run(5000));

    await vi.advanceTimersByTimeAsync(0);

    expect(closeClient).toHaveBeenCalledTimes(1);
    expect(connect).toHaveBeenCalledTimes(2);
    expect(connect).toHaveBeenLastCalledWith(5000);

    ends[1]?.resolve();

    expect(await lastSetupCall).toBe("ok");
  });

  it("lets two setup calls share one connect", async () => {
    const { gate, connect, ends } = gateWithManualConnects();
    const first = outcome(gate.run(5000));
    const second = outcome(gate.run(3000));

    ends[0]?.resolve();

    expect(await first).toBe("ok");
    expect(await second).toBe("ok");
    expect(connect).toHaveBeenCalledTimes(1);
    expect(connect).toHaveBeenCalledWith(5000);
  });

  it("gives a call that comes while a connect is being replaced the new connect", async () => {
    const { gate, connect, ends } = gateWithManualConnects(100);
    const leftRunning = outcome(gate.run());

    await vi.advanceTimersByTimeAsync(100);
    expect(await leftRunning).toContain("Timed out");

    const setupCall = outcome(gate.run(5000));
    const toolCall = outcome(gate.run());

    await vi.advanceTimersByTimeAsync(0);
    expect(connect).toHaveBeenCalledTimes(2);

    ends[1]?.resolve();

    expect(await setupCall).toBe("ok");
    expect(await toolCall).toBe("ok");
  });
});

// A setup call's limit, and what it does when a hook misbehaves.
describe("ConnectGate, limits", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("doesn't retry, or close the connect, when its own wait ran out first", async () => {
    const { gate, connect, closeClient } = gateWithManualConnects(100);
    const toolCall = outcome(gate.run());
    const setupCall = outcome(gate.run(500));

    // The clock lags the timers, as Node's can: the wait ends with time "left".
    vi.setSystemTime(Date.now() - 100);
    await vi.advanceTimersByTimeAsync(500);

    expect(await toolCall).toContain("Timed out");
    expect(await setupCall).toContain("Timed out");
    expect(closeClient).not.toHaveBeenCalled();
    expect(connect).toHaveBeenCalledTimes(1);
  });

  it("starts no connect with too little time left after a joined one fails", async () => {
    const { gate, connect, ends } = gateWithManualConnects();
    const toolCall = outcome(gate.run());
    const setupCall = outcome(gate.run(500));

    await vi.advanceTimersByTimeAsync(480);
    ends[0]?.reject(new Error("refused"));

    expect(await setupCall).toBe("refused");
    expect(await toolCall).toBe("refused");
    expect(connect).toHaveBeenCalledTimes(1);
  });

  it("starts no connect with too little time left after closing the old one", async () => {
    const { gate, connect } = gateWithManualConnects(100, (ends) => {
      setTimeout(() => ends[0]?.reject(new Error("closed")), 480);

      return Promise.resolve();
    });

    void outcome(gate.run());
    await vi.advanceTimersByTimeAsync(100);

    const setupCall = outcome(gate.run(500));

    await vi.advanceTimersByTimeAsync(480);

    expect(await setupCall).toContain("Timed out");
    expect(connect).toHaveBeenCalledTimes(1);
  });

  it("stops waiting on its own connect that never ends, which keeps the slot", async () => {
    const { gate, connect } = gateWithManualConnects(100);
    const setupCall = outcome(gate.run(1000));

    await vi.advanceTimersByTimeAsync(1100);
    expect(await setupCall).toContain("Timed out");
    await expectSlotStillTaken(gate, connect);
  });

  it("keeps the old connect in the slot when closing its client throws", async () => {
    const { gate, connect } = gateWithManualConnects(100, () => {
      throw new Error("close failed");
    });

    void outcome(gate.run());
    await vi.advanceTimersByTimeAsync(100);

    const setupCall = outcome(gate.run(1000));

    await vi.advanceTimersByTimeAsync(1000);
    expect(await setupCall).toContain("Timed out");
    await expectSlotStillTaken(gate, connect);
  });

  it("never has two connects in flight, whoever comes when", async () => {
    let seed = 10;

    const random = (): number => {
      seed = (seed * 16_807) % 2_147_483_647;

      return seed / 2_147_483_647;
    };

    let connected = false;
    let inFlight = 0;
    let most = 0;
    const ends: Array<(error?: Error) => void> = [];

    const connect = (limitMs: number): Promise<void> => {
      inFlight++;
      most = Math.max(most, inFlight);

      return new Promise((resolve, reject) => {
        let open = true;

        const end = (error?: Error): void => {
          if (!open) {
            return;
          }

          open = false;
          inFlight--;
          connected = error == null;

          if (error == null) {
            resolve();
          } else {
            reject(error);
          }
        };

        // Some can't be closed and run well past their limit, as a connect
        // stuck in a hanging close() does.
        const stuck = random() < 0.2;

        if (!stuck) {
          ends.push(end);
        }

        setTimeout(
          () => end(random() < 0.5 ? undefined : new Error("refused")),
          stuck ? limitMs + random() * 2000 : random() * limitMs,
        );
      });
    };

    const gate = new ConnectGate({
      connected: () => connected,
      connect,
      closeClient: () => {
        ends.at(-1)?.(new Error("closed"));

        return Promise.resolve();
      },
      callWaitMs: () => 100,
      backgroundMs: 1000,
    });
    const calls: Array<Promise<string>> = [];

    for (let i = 0; i < 200; i++) {
      // Some calls come after a reset, as an update's do.
      if (random() < 0.3) {
        connected = false;
      }

      const limited = random() < 0.5;

      calls.push(outcome(gate.run(limited ? 1 + random() * 500 : undefined)));
      await vi.advanceTimersByTimeAsync(random() * 100);
    }

    await vi.advanceTimersByTimeAsync(10_000);
    await Promise.all(calls);

    expect(most).toBe(1);
    expect(inFlight).toBe(0);
  });
});

/**
 * A gate whose connects each end when the test says so.
 * @param callWaitMs - How long a call with no limit waits
 * @param closeClient - What closing the client does, given each connect's
 *   ends; by default it fails the latest connect
 * @returns The gate, its hooks and a way to end each connect
 */
function gateWithManualConnects(
  callWaitMs = 10_000,
  closeClient: (ends: Ends) => Promise<void> = (ends) => {
    ends.at(-1)?.reject(new Error("closed"));

    return Promise.resolve();
  },
): {
  gate: ConnectGate;
  connect: ReturnType<typeof vi.fn>;
  closeClient: ReturnType<typeof vi.fn>;
  ends: Ends;
} {
  const ends: Ends = [];
  const connect = vi.fn(
    (_limitMs: number) =>
      new Promise<void>((resolve, reject) => ends.push({ resolve, reject })),
  );
  const close = vi.fn(() => closeClient(ends));
  const gate = new ConnectGate({
    connected: () => false,
    connect,
    closeClient: close,
    callWaitMs: () => callWaitMs,
    backgroundMs: 45_000,
  });

  return { gate, connect, closeClient: close, ends };
}

type Ends = Array<{ resolve: () => void; reject: (error: Error) => void }>;

/**
 * Start a tool call, then a setup call 100 ms later that joins its connect.
 * @param gate - The gate both calls run on
 * @returns Both calls' outcomes, still pending 500 ms in
 */
async function joinAfter100Ms(gate: ConnectGate): Promise<{
  toolCall: Promise<string>;
  setupCall: Promise<string>;
}> {
  const toolCall = outcome(gate.run());

  await vi.advanceTimersByTimeAsync(100);

  const setupCall = outcome(gate.run(5000));

  await vi.advanceTimersByTimeAsync(400);

  return { toolCall, setupCall };
}

/**
 * Check that the first connect still holds the slot: a new call times out
 * without starting another.
 * @param gate - A gate whose calls wait 100 ms
 * @param connect - The gate's connect hook
 */
async function expectSlotStillTaken(
  gate: ConnectGate,
  connect: ReturnType<typeof vi.fn>,
): Promise<void> {
  const toolCall = outcome(gate.run());

  await vi.advanceTimersByTimeAsync(100);
  expect(await toolCall).toContain("Timed out");
  expect(connect).toHaveBeenCalledTimes(1);
}

/**
 * @param promise - A call on the gate
 * @returns What it settled with: "ok" or the error's message
 */
function outcome(promise: Promise<void>): Promise<string> {
  return promise.then(
    () => "ok",
    (error: Error) => error.message,
  );
}
