// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Stop waiting once the signal aborts. Aborting a read isn't enough: one stuck
 * in the OS, as on a network drive that dropped off, never settles.
 * @param work - What to wait for
 * @param signal - Ends the wait; an abort before this call isn't seen
 * @returns The work's result; rejects when the signal aborts first
 */
export function unlessAborted<T>(
  work: Promise<T>,
  signal: AbortSignal,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = (): void => reject(new Error("aborted"));

    signal.addEventListener("abort", abort, { once: true });
    work
      .then(resolve, reject)
      .finally(() => signal.removeEventListener("abort", abort));
  });
}
