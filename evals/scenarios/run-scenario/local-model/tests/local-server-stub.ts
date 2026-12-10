// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { vi } from "vitest";

/**
 * Stub `fetch` as a local model server that answers each path with its body.
 * Unlisted paths are 404.
 *
 * @param routes - Response body per URL path
 * @returns The fetch mock
 */
export function stubLocalServer(
  routes: Record<string, unknown>,
): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async (url: string) => {
    const body = routes[new URL(url).pathname];

    return body === undefined
      ? { ok: false }
      : { ok: true, json: async () => body };
  });

  vi.stubGlobal("fetch", fetchMock);

  return fetchMock;
}
