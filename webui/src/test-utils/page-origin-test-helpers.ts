// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { vi } from "vitest";

/**
 * Serve the "page" from this origin for the test: stubs `window.location`.
 * Undo with `vi.unstubAllGlobals()`.
 * @param origin - The page's origin
 */
export function servePageAt(origin: string): void {
  const { hostname, port, protocol } = new URL(origin);

  vi.stubGlobal("window", {
    location: { origin, hostname, port, protocol },
  });
}

/**
 * Open the page at `url` while keeping the real `window` (for hooks and
 * components). Only `window.location` is replaced; undo with
 * `vi.restoreAllMocks()`.
 * @param url - The page's URL
 */
export function openPageAt(url: string): void {
  // Only `origin` is read, which a URL has too.
  vi.spyOn(window, "location", "get").mockReturnValue(
    new URL(url) as unknown as Location,
  );
}
