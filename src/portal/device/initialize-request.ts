// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { VERSION } from "#src/shared/config.ts";

// The first streamable-HTTP revision. A device that doesn't speak it answers
// with the one it does.
const INITIALIZE_PROTOCOL_VERSION = "2025-03-26";

/**
 * POST a fresh `initialize` to the device with plain fetch. The device is
 * stateless, so this needs no session and leaves nothing behind.
 * @param mcpUrl - The device's MCP URL
 * @param timeoutMs - How long the request may take, body included
 * @returns The response; its body is a JSON object or a one-event SSE stream
 */
export async function initializeRequest(
  mcpUrl: string,
  timeoutMs: number,
): Promise<Response> {
  return await fetch(mcpUrl, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: INITIALIZE_PROTOCOL_VERSION,
        capabilities: {},
        clientInfo: { name: "producer-pal-portal", version: VERSION },
      },
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
}
