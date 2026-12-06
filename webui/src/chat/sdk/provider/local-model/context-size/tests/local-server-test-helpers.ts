// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { vi } from "vitest";

export interface Reply {
  status?: number;
  body?: unknown;
}

export type Routes = Record<string, Reply>;

/**
 * Stub `fetch` to answer each endpoint by path. An unlisted path is a 404 with
 * a non-JSON body. A route may be a function to answer differently per call.
 *
 * @param routes - Reply per path
 * @returns The fetch mock, to inspect calls
 */
export function stubServer(
  routes: Record<string, Reply | (() => Reply)>,
): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async (input: string) => {
    const found = routes[new URL(input).pathname];
    const route = typeof found === "function" ? found() : found;
    const status = route?.status ?? (route ? 200 : 404);
    const text =
      route?.body === undefined
        ? "404 page not found"
        : typeof route.body === "string"
          ? route.body
          : JSON.stringify(route.body);

    return new Response(text, { status });
  });

  vi.stubGlobal("fetch", fetchMock);

  return fetchMock;
}

/**
 * @param fetchMock - A mock from {@link stubServer}
 * @returns Each call as `"<path> <body>"`, the body only when there is one
 */
export function callLog(fetchMock: ReturnType<typeof vi.fn>): string[] {
  return fetchMock.mock.calls.map(([url, init]) => {
    const body = (init as { body?: string } | undefined)?.body;

    const path = new URL(url as string).pathname;

    return body == null ? path : `${path} ${body}`;
  });
}
