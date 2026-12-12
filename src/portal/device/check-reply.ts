// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { VERSION } from "#src/shared/config.ts";
import {
  formatErrorResponse,
  type McpResponse,
} from "#src/shared/mcp-responses.ts";
import { initializeRequest } from "./initialize-request.ts";

const PROBE_TIMEOUT_MS = 2000;
const TROUBLESHOOTING_URL =
  "https://producer-pal.org/support/troubleshooting#connection-issues";

/** What a probe of the device found: damaged replies, no reply in time, or neither */
export type ReplyCheck = "altered" | "silent" | "other";

/**
 * Whether something between the portal and the device is damaging its replies.
 * Antivirus web protection (Norton Safe Web) does: the reply keeps its
 * `transfer-encoding: chunked` header but arrives with no chunk framing. The
 * MCP client can't read that and just waits out its timeout, which looks like
 * a device that isn't there. Never throws.
 * @param mcpUrl - The device's MCP URL
 * @param timeoutMs - How long the check may take
 * @returns "altered" when a reply arrived and broke HTTP framing; "silent"
 *   when the connection was accepted but nothing came back in time; else
 *   "other" (a good reply, or no connection at all)
 */
export async function checkReply(
  mcpUrl: string,
  timeoutMs = PROBE_TIMEOUT_MS,
): Promise<ReplyCheck> {
  try {
    const response = await initializeRequest(mcpUrl, timeoutMs);

    await response.text();

    return "other";
  } catch (error) {
    if (isHttpParserError(error)) {
      return "altered";
    }

    return (error as { name?: unknown } | null)?.name === "TimeoutError"
      ? "silent"
      : "other";
  }
}

// Node's fetch reports broken framing as a TypeError caused by this.
function isHttpParserError(error: unknown): boolean {
  const cause = (error as { cause?: { name?: unknown } } | null)?.cause;

  return cause?.name === "HTTPParserError";
}

/**
 * @param httpUrl - The device's MCP URL the portal was given
 * @param remoteHost - The device's host when it is on another computer, else
 *   null
 * @returns The error response for a device whose replies arrive damaged
 */
export function alteredReplyResponse(
  httpUrl: string,
  remoteHost: string | null | undefined,
): McpResponse {
  // Always an IP address: the security software takes no exception for a name.
  const address =
    remoteHost == null
      ? `the device's address (127.0.0.1 on this computer) in their security software, and to use that address, not "localhost", as the device URL`
      : "the device computer's IP address in their security software, and to use that IP address in the device URL";

  return formatErrorResponse(`❌ Producer Pal's replies are being damaged on the way here.

Something answered at ${httpUrl.replace(/\/mcp$/, "")}, but the reply could not be read. Antivirus web protection (such as Norton Safe Web) likely causes this.
Tell the user to add an exception for ${address}: ${TROUBLESHOOTING_URL}

(Producer Pal ${VERSION})`);
}
