// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// V8 talks to a separate Max for Live "plug-in host" wrapper device (a patch
// hosting `vst~`). The request goes to every wrapper over a named Max bus; only
// the one whose own device id matches `deviceId` answers.

import { requestChannel } from "#src/live-api-adapter/protocols/request-channel.ts";
import {
  MAX_SINGLE_MESSAGE_BYTES,
  oversizedSingleMessageError,
} from "#src/shared/mcp-responses.ts";

/** Named Max bus the wrapper devices listen on. */
const REQUEST_BUS = "ppal-plugin-host-req";

/** Ops that answer fast. A missing wrapper never answers at all. */
const QUICK_TIMEOUT_MS = 3_000;

/** A big synth can take a while to load, and a display search samples a param many times. */
const SLOW_TIMEOUT_MS = 20_000;

/** How a timeout's error begins. A wrapper's own error never does. */
export const NO_ANSWER = "No plug-in host answered";

export type PluginHostOp =
  | "info"
  | "load"
  | "programs"
  | "program"
  | "preset_snapshot"
  | "preset_restore"
  | "params"
  | "set"
  | "write"
  | "find"
  | "lookup"
  | "raw"
  | "map"
  | "unmap"
  | "slots"
  // The PPal Analyzer's ops: its old name, since 2.7.0 devices answer only these.
  | "listener_read"
  | "listener_info";

export interface PluginHostResponse {
  success: boolean;
  error?: string;
  /** The request was too large for one Max message, so nothing was sent. */
  tooLarge?: true;
  [key: string]: unknown;
}

let blockedPluginParams: readonly string[] | undefined;

/**
 * Set which params a wrapper must refuse to search. The list is a setting of
 * this computer, the same on every request, so it is held here instead of being
 * handed down to each place that asks a wrapper.
 * @param names - Text that blocks a param whose name contains it
 */
export function setBlockedPluginParams(
  names: readonly string[] | undefined,
): void {
  blockedPluginParams = names;
}

const channel = requestChannel({
  idPrefix: "plugin-host-",
  transmit: (requestId, payload) => {
    messnamed(REQUEST_BUS, "request", requestId, payload);
  },
  responseMessage: "plugin_host_response",
  timeoutError: (subject, timeoutMs) =>
    `${NO_ANSWER} for ${subject} within ${timeoutMs}ms. ` +
    "Check the device id and that the wrapper device is loaded.",
});

/**
 * Ask the plug-in host wrapper on one device and await its answer.
 * @param deviceId - Live id of the wrapper device
 * @param op - What to ask for
 * @param args - The op's own fields
 * @param maxWaitMs - Wait at most this long, when that is less than the op's usual wait
 * @returns The wrapper's reply, or a failure when none came
 */
export function requestPluginHost(
  deviceId: string,
  op: PluginHostOp,
  args: object = {},
  maxWaitMs = Infinity,
): Promise<PluginHostResponse> {
  if (op === "preset_snapshot" || op === "preset_restore") {
    return transferPreset(deviceId, op, args, maxWaitMs);
  }

  return sendRequest(deviceId, op, args, maxWaitMs);
}

// Only the name crosses the bus. Keep a native reference until the wrapper
// replies, even when it waits for the plug-in to settle before saving.
async function transferPreset(
  deviceId: string,
  op: "preset_snapshot" | "preset_restore",
  args: object,
  maxWaitMs: number,
): Promise<PluginHostResponse> {
  const dict = new Dict();

  try {
    const { blob, ...fields } = args as { blob?: unknown };

    if (op === "preset_restore") {
      if (typeof blob !== "string" || !blob) {
        return { success: false, error: "missing preset state" };
      }

      dict.parse(JSON.stringify({ blob }));
    }

    const result = await sendRequest(
      deviceId,
      op,
      { ...fields, transfer: dict.name },
      maxWaitMs,
    );

    if (!result.success || op === "preset_restore") {
      return result;
    }

    const { blob: state } = JSON.parse(dict.stringify()) as { blob?: unknown };

    if (typeof state !== "string" || !state) {
      return { success: false, error: "no plug-in state received" };
    }

    return { ...result, blob: state };
  } catch {
    return { success: false, error: "could not transfer plug-in state" };
  } finally {
    dict.freepeer();
  }
}

function sendRequest(
  deviceId: string,
  op: PluginHostOp,
  args: object,
  maxWaitMs: number,
): Promise<PluginHostResponse> {
  const usual =
    op === "load" ||
    op === "write" ||
    op === "program" ||
    op === "preset_restore"
      ? SLOW_TIMEOUT_MS
      : QUICK_TIMEOUT_MS;

  const payload = requestPayload(deviceId, op, args);
  const subject = `device id ${deviceId} (${op})`;
  const tooLarge = tooLargeError(payload, subject);
  const sent = channel.send<PluginHostResponse>(
    payload,
    subject,
    tooLarge,
    Math.min(usual, maxWaitMs),
  );

  return tooLarge == null
    ? sent
    : sent.then((response) => ({ ...response, tooLarge: true }));
}

/**
 * Why a wrapper didn't save the plug-in's state after a change it made. The
 * change is in the plug-in but not in the Live Set, and a restore can undo it.
 * @param reply - The wrapper's reply to a plug-in change
 * @returns The wrapper's reason, or undefined when the state was saved
 */
export function unsavedPluginState(
  reply: PluginHostResponse,
): string | undefined {
  return typeof reply.stateError === "string" ? reply.stateError : undefined;
}

/**
 * Ask a device whether it is a plug-in host wrapper, and if so for one op, in
 * one go. A wrapper answers inside the same call, so a device that isn't one
 * costs nothing: no waiting out a timeout.
 * @param deviceId - Live id of the device
 * @param op - What to ask for
 * @param args - The op's own fields
 * @returns The wrapper's reply, or null when the device is not a wrapper. A
 *   request too large for one message is never sent: it fails with `tooLarge`.
 */
export function probePluginHost(
  deviceId: string,
  op: Exclude<PluginHostOp, "program" | "preset_snapshot" | "preset_restore">,
  args: object = {},
): PluginHostResponse | null {
  const payload = requestPayload(deviceId, op, args);
  const tooLarge = tooLargeError(payload, `device id ${deviceId} (${op})`);

  if (tooLarge != null) {
    return { success: false, error: tooLarge, tooLarge: true };
  }

  return channel.probe(payload) as PluginHostResponse | null;
}

/** Where one PPal Analyzer is in measuring a play. */
interface AnalyzerStatus {
  /** It hasn't noticed the transport stop */
  playing: boolean;
  /** The last bar is still to be filed */
  filing: boolean;
}

/**
 * Ask every PPal Analyzer in the Set where it is. The request names no device,
 * so plug-in host wrappers ignore it, and a Set with none answers with nothing
 * at once.
 * @returns One status per analyzer
 */
export function askAnalyzerStatus(): AnalyzerStatus[] {
  // The old name stays: 2.7.0 devices answer only this op.
  return channel
    .probeAll(JSON.stringify({ op: "listener_status" }))
    .filter((reply) => reply.success)
    .map((reply) => {
      const { playing, filing } = reply as PluginHostResponse;

      return { playing: playing === true, filing: filing === true };
    });
}

/**
 * Handle plugin_host_response message from a wrapper device.
 * @param requestId - Request identifier
 * @param responseJson - JSON string of the reply
 */
export function handlePluginHostResponse(
  requestId: string,
  responseJson: string,
): void {
  channel.receive(requestId, responseJson);
}

/**
 * @param deviceId - Live id of the wrapper device
 * @param op - What to ask for
 * @param args - The op's own fields
 * @returns The request, serialized. The ops that search for a value also say
 *   which params are blocked
 */
function requestPayload(
  deviceId: string,
  op: PluginHostOp,
  args: object,
): string {
  const searches = op === "write" || op === "find";

  return JSON.stringify({
    deviceId,
    op,
    ...args,
    ...(searches && { blocked: blockedPluginParams }),
  });
}

/**
 * Max cuts a message past ~32 KB, and the wrapper then can't read it and says
 * nothing. So a big request is refused here instead of sent.
 * @param payload - The request, serialized
 * @param subject - What the request is, for the error text
 * @returns Why it can't be sent, or null when it fits
 */
function tooLargeError(payload: string, subject: string): string | null {
  return oversizedSingleMessageError(
    payload,
    subject,
    "Nothing was sent. Send less in one call.",
    MAX_SINGLE_MESSAGE_BYTES,
  );
}
