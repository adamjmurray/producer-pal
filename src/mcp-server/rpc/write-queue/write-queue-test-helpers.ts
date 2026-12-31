// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { vi } from "vitest";
import { type RequestOverrides } from "#src/mcp-server/helpers/request-overrides/request-overrides.ts";
import { type McpResponse } from "#src/mcp-server/max-api-adapter.ts";
import { markStillRunning } from "./still-running.ts";
import { type AfterWrite, withWriteQueue } from "./write-queue.ts";

export const WRITE = "ppal-update-clip";
export const READ = "ppal-read-clip";
export const TIMEOUT_MS = 45_000;

export interface Sent {
  tool: string;
  args: object;
  overrides?: RequestOverrides;
  queuedMs?: number;
  answer: (response?: McpResponse) => void;
  fail: (error: Error) => void;
}

/**
 * A stand-in V8 that holds every call until the test answers it.
 * @param afterWrite - The queue's afterWrite hook, if any
 * @returns The queued call function and the calls that reached V8
 */
export function setup(afterWrite?: AfterWrite): {
  call: ReturnType<typeof withWriteQueue>;
  sent: Sent[];
} {
  const sent: Sent[] = [];
  const send = vi.fn(
    (
      tool: string,
      args: object,
      overrides?: RequestOverrides,
      queuedMs?: number,
    ) =>
      new Promise<McpResponse>((resolve, reject) => {
        sent.push({
          tool,
          args,
          overrides,
          queuedMs,
          answer: (response) =>
            resolve(response ?? { content: [{ type: "text", text: tool }] }),
          fail: reject,
        });
      }),
  );

  return { call: withWriteQueue(send, () => TIMEOUT_MS, afterWrite), sent };
}

/**
 * A timed-out answer that V8 finishes later.
 * @returns The answer, and a function that delivers V8's late answer
 */
export function timedOutAnswer(): {
  timedOut: McpResponse;
  finishLate: (late: McpResponse | null) => void;
} {
  let finishLate = (_late: McpResponse | null): void => {};
  const timedOut: McpResponse = { content: [], isError: true };

  markStillRunning(
    timedOut,
    new Promise((resolve) => {
      finishLate = resolve;
    }),
  );

  return { timedOut, finishLate };
}

/** @returns Nothing, once pending promise callbacks have run */
export async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await Promise.resolve();
  }
}
