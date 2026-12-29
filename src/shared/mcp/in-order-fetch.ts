// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/** How long one request waits on the one before it. Normally about 10 ms. */
const MAX_WAIT_MS = 1000;

type Fetch = (url: string | URL, init?: RequestInit) => Promise<Response>;

/**
 * A fetch for one MCP client that keeps its tool calls in order: each request
 * goes out once the server has started answering the one before it.
 *
 * A model's calls from one step start together, but each may open its own
 * connection, and then they arrive in any order: a play could run before the
 * change it was meant to play. The server queues calls as they arrive, so it
 * can't tell. It sends its headers when a call arrives, not when the tool is
 * done, so this waits on neither a long call nor its timeout.
 *
 * A server that doesn't start answering holds the next request only briefly,
 * so one lost request can't block the client for good.
 *
 * @returns The fetch, for the client's transport
 */
export function inOrderFetch(): Fetch {
  // Settles once the latest request has arrived, as far as we can tell.
  let arrived: Promise<void> = Promise.resolve();

  return async (url, init) => {
    const response = arrived.then(() => fetch(url, init));

    arrived = arrived.then(() => answeredOrLate(response));

    return await response;
  };
}

/**
 * @param response - A request that has just been sent
 * @returns Once it has an answer, has failed, or has taken too long
 */
async function answeredOrLate(response: Promise<Response>): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, MAX_WAIT_MS);
  });

  await Promise.race([Promise.allSettled([response]), late]);
  clearTimeout(timer);
}
