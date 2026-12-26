// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Best-effort JSON read; returns null on failure.
 * @param response - Fetch response
 * @returns Parsed JSON or null
 */
export async function safeJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}
