// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Whether one envelope line fits in the single Max message a write is sent as.
// A message holds fewer points than a repeat may ask for.

import { MAX_SINGLE_MESSAGE_BYTES } from "#src/shared/mcp-responses.ts";
import {
  ENVELOPE_ROUTES,
  type EnvelopeWritePoint,
} from "../remote-script-envelope-contract.ts";
import { REMOTE_SCRIPT_REQUEST_TIMEOUT_MS } from "#src/tools/device/create/helpers/remote-script-contract.ts";
import { remoteScriptExpiry } from "#src/tools/shared/remote-script/remote-script-wait.ts";

/** The longest expiry a write is sent with: the longest wait V8 gives one. */
const LONGEST_EXPIRY_MS = remoteScriptExpiry(REMOTE_SCRIPT_REQUEST_TIMEOUT_MS);

/**
 * Why a write is too large for one Max message, checked before anything is
 * changed. It never measures less than the message that will be sent.
 * @param request - What the write sends besides its points
 * @param writePoints - The points to send
 * @returns The reason, or undefined when it fits
 */
export function sizeRefusal(
  request: object,
  writePoints: readonly EnvelopeWritePoint[],
): string | undefined {
  return messageSize(request, writePoints) > MAX_SINGLE_MESSAGE_BYTES
    ? tooManyPoints(request, writePoints)
    : undefined;
}

// --- Helpers below main exports ---

/**
 * @param request - The rest of what the write sends
 * @param points - The points to send
 * @returns The size of the write's Max message, with the longest expiry
 */
function messageSize(
  request: object,
  points: readonly EnvelopeWritePoint[],
): number {
  return JSON.stringify({
    route: ENVELOPE_ROUTES.write,
    args: { ...request, points, expiresInMs: LONGEST_EXPIRY_MS },
  }).length;
}

/**
 * Why a line too large for one Max message wasn't sent.
 * @param request - The rest of what the write sends
 * @param points - The points that didn't fit
 * @returns The reason, with a rough count of how many would fit
 */
export function tooManyPoints(
  request: object,
  points: readonly EnvelopeWritePoint[],
): string {
  // Room left once the route, the clip and the longest expiry are in.
  const room = MAX_SINGLE_MESSAGE_BYTES - messageSize(request, []);
  const fit = Math.min(
    points.length - 1,
    Math.floor((points.length * room) / JSON.stringify(points).length),
  );

  return `not written: ${points.length} points are too many to send in one write (about ${fit} fit)`;
}
