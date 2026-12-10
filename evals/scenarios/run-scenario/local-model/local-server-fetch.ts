// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { localServerRoot } from "#webui/chat/sdk/provider/local-model/local-server-root.ts";
import {
  LOCAL_CONFIG,
  validateApiKey,
} from "#evals/shared/provider-configs.ts";

const LOOKUP_TIMEOUT_MS = 3000;

/**
 * Fetch JSON from a local model server with a short timeout. Never throws.
 *
 * @param path - Absolute path on the server, e.g. "/api/ps"
 * @param baseUrl - Local server base URL, with or without `/v1`; a path prefix is kept
 * @param body - JSON body to POST; omit for a GET
 * @returns The parsed response, or undefined on any failure
 */
export async function fetchLocalServerJson(
  path: string,
  baseUrl: string,
  body?: unknown,
): Promise<unknown> {
  try {
    const auth = { Authorization: `Bearer ${validateApiKey(LOCAL_CONFIG)}` };
    const response = await fetch(`${localServerRoot(baseUrl)}${path}`, {
      signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
      headers: auth,
      ...(body !== undefined && {
        method: "POST",
        headers: { ...auth, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    });

    return response.ok ? await response.json() : undefined;
  } catch {
    return undefined;
  }
}
