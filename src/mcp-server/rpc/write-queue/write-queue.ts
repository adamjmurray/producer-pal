// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { errorMessage } from "#src/shared/error-message.ts";
import { formatErrorResponse } from "#src/shared/mcp-responses.ts";
import { type McpResponse } from "../../max-api-adapter.ts";
import { nodeError, nodeInfo } from "../../node-for-max-logger.ts";
import { markChangedNothing } from "../remote-script/forwarded/changed-nothing.ts";
import { type RequestOverrides } from "../../helpers/request-overrides/request-overrides.ts";
import {
  isPlaybackHold,
  isQueuedCall,
  skipsPlaybackHold,
  startsPlayback,
} from "./write-calls.ts";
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

/**
 * Who has the turn. `calls` is how many calls V8 runs in it: one, or two while a
 * stop runs beside the playback hold it ends. `holding` is true from when V8 has
 * a playback hold until it answers.
 */
const turn = { calls: 0, holding: false };

/**
 * A queued write. `start` gives it the turn; `canSkip` says whether it can run
 * now, beside the playback hold that has the turn.
 */
type QueuedWrite = { start: () => void; canSkip: () => boolean };

/** Queued writes, oldest first. */
const waiting: QueuedWrite[] = [];

/** A write that has arrived, with the reads held until it answers. */
type TrackedWrite = { readers: Set<HeldRead> };

/** A read waiting on `remaining` writes; `release` sends it. */
type HeldRead = { remaining: number; release: () => void };

/** Writes that have arrived and V8 hasn't finished, oldest first. */
const unanswered = new Set<TrackedWrite>();

/** The held reads that start playback once sent, oldest first. */
const heldStarts = new Set<HeldRead>();

/**
 * Run write calls, and playback holds, one at a time in arrival order. V8 runs
 * other requests while one waits on the remote script, so a parallel write could
 * shift the tracks or clips a waiting write already looked up.
 *
 * A read waits for the writes that arrived before it, or it could see one half
 * done; reads never wait for each other. When a write answers, the reads it was
 * holding are sent before the next write starts, so V8 sees them in arrival order.
 *
 * A stop is sent beside a playback hold, once every write or clip launch that
 * arrived before it has been sent. The turn passes when both are done.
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

    const isHold = isPlaybackHold(tool, args);
    const markAnswered = trackWrite();
    // takeTurn marks the write answered itself when it won't run.
    const taken = await takeTurn(tool, budget, signal, {
      markAnswered,
      skipsHold: skipsPlaybackHold(tool, args),
    });

    if ("notRun" in taken) {
      return notRunResponse(taken.notRun);
    }

    // V8 is done with the call.
    const endInV8 = (): void => {
      if (isHold) {
        turn.holding = false;
      }

      markAnswered();
    };

    // Send the held reads now; the next write also waits for afterWrite.
    // Never throws, so the turn always passes.
    const finish = (answer: McpResponse | undefined): void => {
      endInV8();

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
      const answer = sendAfter(tool, args, rest, taken.waitedMs);

      // Only now: a stop V8 got first would end nothing, and the play would
      // then start after it.
      if (isHold) {
        turn.holding = true;
        startSkipping();
      }

      response = await answer;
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
          endInV8();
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
 * @param write - The write
 * @param write.markAnswered - Marks it answered; called as soon as it is known
 *   it won't run
 * @param write.skipsHold - Whether it runs beside a playback hold
 * @returns How long it waited, or why it won't run
 */
function takeTurn(
  tool: string,
  budget: Budget,
  signal: AbortSignal | undefined,
  { markAnswered, skipsHold }: { markAnswered: () => void; skipsHold: boolean },
): Promise<Turn> {
  if (signal?.aborted === true) {
    markAnswered();

    return Promise.resolve({ notRun: disconnectedText() });
  }

  // Sent before a clip launch that arrived first, a stop would end the hold and
  // the clips would then start playback again.
  const startsAhead = [...heldStarts];
  const canSkip = (): boolean =>
    skipsHold &&
    isHoldAlone() &&
    !startsAhead.some((read) => heldStarts.has(read));

  if (turn.calls === 0 || (waiting.length === 0 && canSkip())) {
    turn.calls++;

    return Promise.resolve({ waitedMs: 0 });
  }

  nodeInfo(`Queued ${tool} behind ${waiting.length + 1} write call(s)`);

  const queuedAt = Date.now();
  const { leftMs, minRunMs } = budget;

  return new Promise((resolve) => {
    const leave = (result: Turn): void => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);

      const index = waiting.indexOf(queued);

      if ("notRun" in result) {
        markAnswered();
      }

      resolve(result);

      if (index >= 0) {
        waiting.splice(index, 1);
        // It may have been all that kept a stop from the hold.
        startSkipping();
      }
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

    const queued: QueuedWrite = { start, canSkip };
    const onAbort = (): void => leave({ notRun: disconnectedText() });
    const timer = setTimeout(
      () => leave({ notRun: outOfTimeText(Date.now() - queuedAt) }),
      leftMs - minRunMs,
    );

    signal?.addEventListener("abort", onAbort);
    waiting.push(queued);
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
      heldStarts.delete(held);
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
      // It may have been all that kept a stop from the hold.
      startSkipping();
    };

    const timer = setTimeout(() => {
      leave();
      resolve(notRunResponse(outOfTimeText(Date.now() - since)));
      startSkipping();
    }, leftMs - minRunMs);

    signal?.addEventListener("abort", onAbort);

    const held: HeldRead = { remaining: unanswered.size, release };

    for (const write of unanswered) {
      write.readers.add(held);
    }

    if (startsPlayback(tool, args)) {
      heldStarts.add(held);
    }
  });
}

/**
 * End one call's part in the turn. The last to end hands it to the oldest queued
 * write, or frees it.
 */
function passTurn(): void {
  turn.calls--;

  if (turn.calls === 0) {
    startNext();
  } else {
    // A stop that was refused leaves the hold running, for the next stop to end.
    startSkipping();
  }
}

/** Start the oldest queued write if it can run beside the playback hold. */
function startSkipping(): void {
  if (waiting[0]?.canSkip() === true) {
    startNext();
  }
}

/** Start the oldest queued write, if any. */
function startNext(): void {
  const next = waiting.shift();

  if (next) {
    turn.calls++;
    next.start();
  }
}

/**
 * Whether a playback hold has the turn with no stop beside it yet. One at a
 * time: a stop can write the timeline, and the last one sent has to win.
 * @returns True when the turn is a playback hold's alone
 */
function isHoldAlone(): boolean {
  return turn.holding && turn.calls === 1;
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
