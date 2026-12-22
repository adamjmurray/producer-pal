// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Per-request buffering for emitWarning(), so a warning lands on the response of
// the request that produced it.
//
// Warnings used to be buffered in the Max patch: a `list.group` fed by v8 outlet
// 1, joined onto whatever response came out next. The patch has no request
// identity, and parallel tool calls are routine, so a warning could be appended
// to an unrelated response — or wiped by the next request's arrival before anyone
// saw it. The buffer lives here instead, where the request is known.
//
// There is one active capture, and V8 has no async context to hang it off, so
// keeping it pointed at the right request takes four rules. All are
// load-bearing: drop one and warnings silently swap requests, or reach nobody.
//
//  1. A request re-asserts its own capture after every await it performs
//     (resumeWarningCapture), on every path back out — a catch that unwinds an
//     awaited section is one of them. It cannot assume the capture it began is
//     still active: another request that started while it was parked has since
//     made itself active.
//  2. Every promise V8 can suspend on clears the capture for the wait and
//     restores it on resume (suspendWarningCapture). Three exist —
//     requestNode, requestCodeExecution, and the Task-backed sleep — and a
//     fourth has to do the same.
//  3. A `void`-ed async call is a suspension point too, in the caller
//     (detachWarningCapture). It runs into rule 2 with the caller's capture
//     active, so rule 2 pockets that capture and reinstates it whenever the
//     work resumes — over whatever request is running by then.
//  4. A capture that has responded is dead, and never becomes active again.
//     Fire-and-forget work outlives its request, so the capture a resume hands
//     back may be one nobody is going to read.
//
// Between stretches nothing is active, and that is the point: a warning with no
// request in flight (a Max setter, or async work that outlived its response) has
// no response to land on, so it goes to the Max console instead of contaminating
// someone else's.
//
// A warning never names the tool that raised it. It rides in the tool_result for
// one tool_use, so the conversation already says which call it came from.

/** Warnings collected for one in-flight request. */
export interface WarningCapture {
  /** Which request this is; rises with every capture begun. */
  id: number;
  messages: string[];
  dropped: number;
  /**
   * True once the request has responded. A pointer alone can't say that, and
   * async work outliving a response hands its capture back on resume — see
   * suspendWarningCapture.
   */
  ended: boolean;
  /** Keys already handed to alreadyWarnedOnce this request. */
  warnedOnce: Set<string>;
  /**
   * What the request's writes proved. "none": every write run was proven to
   * change nothing. "maybe": one may have. Unset: nothing reported.
   */
  writes?: "none" | "maybe";
}

/**
 * Ceiling on warnings held for one request, matching the `list.group 1000` this
 * replaces. A tool looping over a big selection can warn per item, and the
 * response has to stay sendable.
 */
export const MAX_CAPTURED_WARNINGS = 1000;

let activeCapture: WarningCapture | null = null;

let lastRequestId = 0;

/**
 * How many times any request has parked on a suspendWarningCapture promise.
 * Every such park lets Max run another request, so anything a request cached
 * about the Live Set can be stale once this number has moved.
 */
let suspensions = 0;

/**
 * @returns A number that rises each time a request parks, so a cache can tell
 *   that another request may have run since it last looked
 */
export function suspensionCount(): number {
  return suspensions;
}

/**
 * Start collecting warnings for a request, making it the active capture.
 *
 * @returns The new capture, to pass to endWarningCapture
 */
export function beginWarningCapture(): WarningCapture {
  activeCapture = {
    id: ++lastRequestId,
    messages: [],
    dropped: 0,
    ended: false,
    warnedOnce: new Set(),
  };

  return activeCapture;
}

/**
 * Make a request's capture active again after one of its awaits.
 *
 * Needed because another request may have started, and made itself active, while
 * this one was parked. Without it this request's remaining warnings land on that
 * other request's response.
 *
 * @param capture - The capture returned by beginWarningCapture
 */
export function resumeWarningCapture(capture: WarningCapture): void {
  activeCapture = capture;
}

/**
 * @returns The id of the request in flight, or null with none. Tool code only
 *   runs inside a request, so null means a call from outside one.
 */
export function currentRequestId(): number | null {
  return activeCapture?.id ?? null;
}

/**
 * Stop collecting for a request and read back what it gathered.
 *
 * Only clears the active capture when it is still this one: with requests
 * overlapping, the one finishing here may not be the one currently running.
 *
 * @param capture - The capture returned by beginWarningCapture
 * @returns The warnings to append to this request's response
 */
export function endWarningCapture(capture: WarningCapture): string[] {
  capture.ended = true;

  if (activeCapture === capture) {
    activeCapture = null;
  }

  if (capture.dropped > 0) {
    return [
      ...capture.messages,
      `${capture.dropped} more warning(s) dropped (limit ${MAX_CAPTURED_WARNINGS})`,
    ];
  }

  return capture.messages;
}

/**
 * Record a warning against the request in flight.
 *
 * @param message - The warning text
 * @returns Whether a request took it; false means the caller has to report it
 *   some other way, because no response is coming
 */
export function recordWarning(message: string): boolean {
  if (activeCapture == null || activeCapture.ended) {
    return false;
  }

  if (activeCapture.messages.length < MAX_CAPTURED_WARNINGS) {
    activeCapture.messages.push(message);
  } else {
    activeCapture.dropped++;
  }

  return true;
}

/**
 * Whether a key has already been warned about for the request in flight. Marks
 * it seen either way, so a lesson that stays true for the whole request (a
 * comma-separated list naming several targets it applies to) is only told
 * once, however many targets trigger it.
 *
 * With no request in flight there is nothing to dedupe against — each call
 * reports and goes to the Max console on its own, same as any other warning
 * raised outside a request.
 *
 * @param key - Identifies the lesson, not the specific message
 * @returns True when this key already warned this request
 */
export function alreadyWarnedOnce(key: string): boolean {
  if (activeCapture == null) {
    return false;
  }

  if (activeCapture.warnedOnce.has(key)) {
    return true;
  }

  activeCapture.warnedOnce.add(key);

  return false;
}

/**
 * Report what a write run did to the Set, against the request in flight. One
 * "maybe" outweighs any number of "none". Ignored with no request in flight.
 *
 * @param provenUnchanged - True only when the run provably changed nothing
 */
export function recordWriteRun(provenUnchanged: boolean): void {
  if (activeCapture == null || activeCapture.ended) {
    return;
  }

  activeCapture.writes =
    provenUnchanged && activeCapture.writes !== "maybe" ? "none" : "maybe";
}

/**
 * @param capture - The capture returned by beginWarningCapture
 * @returns True when the request's writes were all proven to change nothing;
 *   false when one may have, or none reported (a read tool, say)
 */
export function changedNothing(capture: WarningCapture): boolean {
  return capture.writes === "none";
}

/**
 * @param capture - The capture returned by beginWarningCapture
 * @returns True when a write the request ran may have changed the Set
 */
export function mayHaveChanged(capture: WarningCapture): boolean {
  return capture.writes === "maybe";
}

/**
 * Await a promise with no capture active, restoring the caller's on resume.
 *
 * Wrap every promise V8 can suspend on. Clearing for the wait is what sends a
 * warning raised while nothing is running to the Max console instead of onto a
 * parked request; restoring is what lets the tool code above this keep warning
 * into its own request after the round trip.
 *
 * @param promise - The promise to await
 * @returns The promise's value
 */
export async function suspendWarningCapture<T>(
  promise: Promise<T>,
): Promise<T> {
  const suspended = activeCapture;

  suspensions++;
  activeCapture = null;

  try {
    return await promise;
  } finally {
    // Fire-and-forget work outlives the request that started it, so the capture
    // saved above can have responded while this was parked. Handing it back
    // would swallow the continuation's warnings and, worse, leave a dead
    // capture installed for whatever warns next. Nothing to resume: the
    // continuation has no response to ride, so its warnings go to the Max
    // console, and a request actually running re-asserts its own capture.
    activeCapture = suspended?.ended === false ? suspended : null;
  }
}

/**
 * Start fire-and-forget work with no capture active, restoring the caller's
 * once it parks.
 *
 * Wrap every `void`-ed async call made from inside a request. Without this the
 * work runs into its first suspendWarningCapture holding the caller's capture,
 * which pockets it and reinstates it whenever the work resumes — over whatever
 * request is running by then, so that request's warnings go to the caller's
 * response. Detaching first makes the suspend see nothing, and the work's own
 * warnings go to the Max console, where warnings with no response to ride
 * belong.
 *
 * @param start - Starts the work; its promise is deliberately not awaited
 */
export function detachWarningCapture(start: () => Promise<unknown>): void {
  const caller = activeCapture;

  activeCapture = null;

  try {
    void start();
  } finally {
    activeCapture = caller;
  }
}

/** Drop any capture left active by a previous test. For test setup only. */
export function resetWarningCapture(): void {
  activeCapture = null;
}

/**
 * What the active capture has collected so far, without ending it. For tests
 * only — this is how a test asserts a tool warned, since a warning no longer
 * leaves V8 anywhere a mock can see it.
 *
 * @returns The warnings recorded so far, or empty when nothing is capturing
 */
export function capturedWarnings(): string[] {
  return activeCapture?.messages ?? [];
}

/**
 * Forget what the active capture has collected, keeping it active. For tests
 * only — the equivalent of clearing a mock partway through a test, so a later
 * assertion sees only what the second half raised.
 */
export function clearCapturedWarnings(): void {
  if (activeCapture != null) {
    activeCapture.messages.length = 0;
    activeCapture.dropped = 0;
  }
}
