// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { errorMessage } from "#src/shared/error-message.ts";
import { formatErrorResponse } from "#src/shared/mcp-responses.ts";
import { type McpResponse } from "../../max-api-adapter.ts";
import { nodeError, nodeInfo } from "../../node-for-max-logger.ts";
import { markChangedNothing } from "../remote-script/forwarded/changed-nothing.ts";
import { type RequestOverrides } from "../../helpers/request-overrides/request-overrides.ts";
import { isQueuedCall } from "./write-calls.ts";
import { whenFinished } from "./still-running.ts";

/** `usedMs` is how much of its timeout the call used before the queue. */
type SendToolCall = (
  tool: string,
  args: object,
  overrides?: RequestOverrides,
  usedMs?: number,
) => Promise<McpResponse>;

/** Sends one call to V8; `waitedMs` is how much of its timeout is used up. */
type SendToV8 = (
  tool: string,
  args: object,
  overrides: RequestOverrides,
  waitedMs?: number,
) => Promise<McpResponse>;

/**
 * Runs once V8 is done with a write, with its answer (undefined when sending
 * threw). A returned promise holds the next write, not the caller or the held
 * reads, until it settles. Never runs for a timed-out write the adapter gave
 * up on: V8 may still be running it.
 */
export type AfterWrite = (
  tool: string,
  args: object,
  response: McpResponse | undefined,
) => Promise<void> | undefined;

type Turn = { waitedMs: number } | { notRun: string };

/** What is left of a call's timeout, and the least it needs left to start. */
type Budget = { leftMs: number; minRunMs: number };

/** Least time a queued write needs left to be worth starting. */
export const MIN_RUN_BUDGET_MS = 5_000;

/** A write is running in V8. Stays true while the turn passes down the queue. */
let busy = false;

/** Queued writes, oldest first. Each starts when called. */
const waiting: (() => void)[] = [];

/** A write that has arrived, with the reads held until it answers. */
type TrackedWrite = { readers: Set<HeldRead> };

/** A read waiting on `remaining` writes; `release` sends it. */
type HeldRead = { remaining: number; release: () => void };

/** Writes that have arrived and V8 hasn't finished, oldest first. */
const unanswered = new Set<TrackedWrite>();

/**
 * Run write calls one at a time, in arrival order, along with the calls that hold
 * the queue without writing (wait-for-stop). V8 runs other requests
 * while one waits on the remote script, so a parallel write could shift the
 * tracks or clips a waiting write already looked up.
 *
 * A read waits for the writes that arrived before it, then runs alongside
 * whatever comes next; reads never wait for each other. Otherwise a read sent
 * in parallel with a write sees it half done (two of its three envelopes).
 * When a write answers, the reads it was holding are sent before the next
 * write starts, so V8 sees them in arrival order.
 *
 * Waiting counts toward the call's own timeout, as does any time it used
 * before it got here, so the caller still hears back within it. A call that
 * gets down to MIN_RUN_BUDGET_MS (or half its timeout) before it can run, or
 * whose caller goes away, never runs. A write that times out answers its
 * caller, but V8 may still be running it, so it keeps the turn and the reads
 * behind it until V8 answers late or the adapter gives up.
 *
 * @param send - Sends one call to V8 with how much of its timeout is used up
 *   (time before the queue plus time in it), and resolves with its answer
 * @param getTimeoutMs - Reads the default timeout, for calls without an override
 * @param afterWrite - Runs after each write; see AfterWrite
 * @returns The same call, with writes queued and reads behind them
 */
export function withWriteQueue(
  send: SendToV8,
  getTimeoutMs: () => number,
  afterWrite: AfterWrite = () => undefined,
): SendToolCall {
  return async (tool, args, overrides, usedMs = 0) => {
    // The signal is for the queue only; V8 gets the rest.
    const { signal, ...rest } = overrides ?? {};
    const timeoutMs = rest.timeoutMs ?? getTimeoutMs();
    const budget: Budget = {
      leftMs: timeoutMs - usedMs,
      minRunMs: Math.min(MIN_RUN_BUDGET_MS, timeoutMs / 2),
    };
    // Never reports more time used than the caller's whole limit.
    const sendAfter: SendToV8 = (name, callArgs, callOverrides, waitedMs = 0) =>
      send(
        name,
        callArgs,
        callOverrides,
        Math.min(timeoutMs, usedMs + waitedMs),
      );

    // The same rule as a call that waited in the queue. Time used before the
    // queue is the device link check.
    if (budget.leftMs < budget.minRunMs) {
      return notRunResponse(deviceOutOfTimeText(usedMs, timeoutMs));
    }

    if (!isQueuedCall(tool, args)) {
      return unanswered.size === 0
        ? await sendAfter(tool, args, rest)
        : await holdRead(sendAfter, tool, args, rest, budget, signal);
    }

    const markAnswered = trackWrite();
    // takeTurn marks the write answered itself when it won't run.
    const turn = await takeTurn(tool, budget, signal, markAnswered);

    if ("notRun" in turn) {
      return notRunResponse(turn.notRun);
    }

    // Send the held reads now; the next write also waits for afterWrite.
    // Never throws, so the turn always passes.
    const finish = (answer: McpResponse | undefined): void => {
      markAnswered();

      let after: Promise<void> | undefined;

      try {
        after = afterWrite(tool, args, answer);
      } catch (error) {
        nodeError(`After ${tool}: ${errorMessage(error)}`);
      }

      if (after == null) {
        passTurn();
      } else {
        void after.then(passTurn, passTurn);
      }
    };

    let response: McpResponse;

    try {
      response = await sendAfter(tool, args, rest, turn.waitedMs);
    } catch (error) {
      finish(undefined);
      throw error;
    }

    const finished = whenFinished(response);

    if (finished == null) {
      finish(response);
    } else {
      nodeInfo(`${tool} timed out; holding later calls until V8 finishes it`);
      void finished.then((late) => {
        if (late == null) {
          markAnswered();
          passTurn();
        } else {
          finish(late);
        }
      });
    }

    return response;
  };
}

/**
 * Hold reads that arrive from now on until this write answers.
 * @returns Marks the write answered and sends the reads waiting only on it,
 *   oldest first; call it once
 */
function trackWrite(): () => void {
  const write: TrackedWrite = { readers: new Set() };

  unanswered.add(write);

  return () => {
    unanswered.delete(write);

    for (const read of write.readers) {
      read.remaining--;

      if (read.remaining === 0) {
        read.release();
      }
    }
  };
}

/**
 * Wait for this write's turn, or until it runs out of time or its caller goes.
 * @param tool - Tool name, for the log
 * @param budget - What is left of the call's timeout, and the least it needs
 * @param signal - Aborts when the caller goes away
 * @param markAnswered - Marks the write answered; called as soon as it is
 *   known the write won't run
 * @returns How long it waited, or why it won't run
 */
function takeTurn(
  tool: string,
  budget: Budget,
  signal: AbortSignal | undefined,
  markAnswered: () => void,
): Promise<Turn> {
  if (signal?.aborted === true) {
    markAnswered();

    return Promise.resolve({ notRun: disconnectedText() });
  }

  if (!busy) {
    busy = true;

    return Promise.resolve({ waitedMs: 0 });
  }

  nodeInfo(`Queued ${tool} behind ${waiting.length + 1} write call(s)`);

  const queuedAt = Date.now();
  const { leftMs, minRunMs } = budget;

  return new Promise((resolve) => {
    const leave = (turn: Turn): void => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);

      const index = waiting.indexOf(start);

      if (index >= 0) {
        waiting.splice(index, 1);
      }

      if ("notRun" in turn) {
        markAnswered();
      }

      resolve(turn);
    };

    // The previous write can answer after the give-up point but before the
    // timer fires, so check again here, and pass the turn on if too late.
    const start = (): void => {
      const waitedMs = Date.now() - queuedAt;

      if (leftMs - waitedMs < minRunMs) {
        leave({ notRun: outOfTimeText(waitedMs) });
        passTurn();
      } else {
        leave({ waitedMs });
      }
    };

    const onAbort = (): void => leave({ notRun: disconnectedText() });
    const timer = setTimeout(
      () => leave({ notRun: outOfTimeText(Date.now() - queuedAt) }),
      leftMs - minRunMs,
    );

    signal?.addEventListener("abort", onAbort);
    waiting.push(start);
  });
}

/**
 * Hold a read until every write ahead of it has answered, then send it right
 * away (in the same step the last of them answers), or give up if it runs out
 * of time or its caller goes.
 * @param send - Sends one call to V8
 * @param tool - Tool name
 * @param args - The call's arguments
 * @param rest - The call's overrides, minus the signal
 * @param budget - What is left of the call's timeout, and the least it needs
 * @param signal - Aborts when the caller goes away
 * @returns V8's answer, or why it didn't run
 */
function holdRead(
  send: SendToV8,
  tool: string,
  args: object,
  rest: RequestOverrides,
  budget: Budget,
  signal: AbortSignal | undefined,
): Promise<McpResponse> {
  if (signal?.aborted === true) {
    return Promise.resolve(disconnectedResponse());
  }

  nodeInfo(`${tool} waits for ${unanswered.size} write call(s)`);

  const since = Date.now();
  const { leftMs, minRunMs } = budget;

  return new Promise((resolve, reject) => {
    let settled = false;

    // False if the read already left (timed out, aborted or sent).
    const leave = (): boolean => {
      if (settled) {
        return false;
      }

      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);

      return true;
    };

    // The writes can answer after the give-up point but before the timer fires.
    const release = (): void => {
      if (!leave()) {
        return;
      }

      const waitedMs = Date.now() - since;

      if (leftMs - waitedMs < minRunMs) {
        resolve(notRunResponse(outOfTimeText(waitedMs)));

        return;
      }

      try {
        resolve(send(tool, args, rest, waitedMs));
      } catch (error) {
        reject(error);
      }
    };

    const onAbort = (): void => {
      leave();
      resolve(disconnectedResponse());
    };

    const timer = setTimeout(() => {
      leave();
      resolve(notRunResponse(outOfTimeText(Date.now() - since)));
    }, leftMs - minRunMs);

    signal?.addEventListener("abort", onAbort);

    const held: HeldRead = { remaining: unanswered.size, release };

    for (const write of unanswered) {
      write.readers.add(held);
    }
  });
}

/** Hand the turn to the oldest queued write, or free it. */
function passTurn(): void {
  const next = waiting.shift();

  if (next) {
    next();
  } else {
    busy = false;
  }
}

/**
 * @param text - Why the call didn't run
 * @returns An error answer that counts as changing nothing
 */
function notRunResponse(text: string): McpResponse {
  const response = formatErrorResponse(text);

  markChangedNothing(response);

  return response;
}

/**
 * @param waitedMs - Time spent waiting
 * @returns The answer for a call that ran out of time waiting
 */
function outOfTimeText(waitedMs: number): string {
  return outOfTime(waitedMs, "for other Producer Pal writes to finish");
}

/**
 * @param usedMs - Time the device's link check took
 * @param capMs - The most it may report, for a call that arrived already
 *   past its limit
 * @returns The answer for a call whose link check left too little time
 */
function deviceOutOfTimeText(usedMs: number, capMs: number): string {
  return outOfTime(
    Math.min(usedMs, capMs),
    "for Producer Pal's device to answer",
  );
}

/**
 * @param waitedMs - Time spent waiting
 * @param forWhat - What it waited for
 * @returns The answer for a call that ran out of time waiting
 */
function outOfTime(waitedMs: number, forWhat: string): string {
  const seconds = Number((waitedMs / 1000).toFixed(1));

  return `Not run: waited ${seconds}s ${forWhat} and ran out of time. Nothing changed; retry it.`;
}

/** @returns The answer for a call whose caller went away while it waited */
export function disconnectedResponse(): McpResponse {
  return notRunResponse(disconnectedText());
}

/** @returns The text for a call whose caller went away while it waited */
function disconnectedText(): string {
  return "Not run: the caller disconnected before its turn. Nothing changed.";
}
