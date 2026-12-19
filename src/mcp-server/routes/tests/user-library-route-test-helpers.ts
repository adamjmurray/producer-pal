// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { join } from "node:path";
import { expect } from "vitest";
import { errorOf } from "../../tests/config-dir-test-helpers.ts";

/**
 * Checks that a route refuses a missing, blank or non-string userLibrary.
 * @param post - Sends a JSON body to the route
 */
export async function expectBlankUserLibraryRejected(
  post: (body: unknown) => Promise<Response>,
): Promise<void> {
  for (const body of [{}, { userLibrary: "  " }, { userLibrary: 7 }]) {
    const res = await post(body);

    expect(res.status).toBe(400);
    expect(await errorOf(res)).toBe("userLibrary must be a non-empty string");
  }
}

/**
 * Checks that a route refuses a folder that isn't there and a relative path.
 * @param post - Sends a JSON body to the route
 * @param library - An existing folder to build the missing path under
 */
export async function expectBadUserLibraryRejected(
  post: (body: unknown) => Promise<Response>,
  library: string,
): Promise<void> {
  const missing = await post({ userLibrary: join(library, "nope") });
  const relative = await post({ userLibrary: "User Library" });

  expect(missing.status).toBe(400);
  expect(await errorOf(missing)).toMatch(/^Not a folder/);
  expect(relative.status).toBe(400);
  expect(await errorOf(relative)).toMatch(/^Not an absolute path/);
}
