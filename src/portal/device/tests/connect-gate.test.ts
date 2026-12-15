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
