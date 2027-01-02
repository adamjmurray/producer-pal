// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Adapter for communication between Node.js MCP server and Max v8 environment

import crypto from "node:crypto";
import Max from "max-api";
import { errorMessage } from "#src/shared/error-message.ts";
import {
  formatErrorResponse,
  MAX_NODE_TO_V8_BYTES,
  oversizedSingleMessageError,
  reassembleChunks,
  WARNING_PREFIX,
  type McpErrorCode,
} from "#src/shared/mcp-responses.ts";
import { listen } from "./rpc/listen/listen.ts";
import { attachSampleAudio } from "./rpc/audio-files/attach-sample-audio.ts";
import { deleteDecodedWavs } from "./rpc/audio-files/decoded-wavs/decoded-wav-files.ts";
import { ensureSilenceWav } from "./rpc/audio-files/silent-wav-generator.ts";
import { markChangedNothing } from "./rpc/remote-script/forwarded/changed-nothing.ts";
import {
  isLinkDown,
  LINK_DOWN_ADVICE,
  LINK_RECHECK_MS,
  linkCheck,
  linkDownCause,
  recheckLinkAfterTimeout,
} from "./rpc/link-check/link-check.ts";
import { handleCodeExecRequest } from "./code-exec-protocol.ts";
import { type RequestOverrides } from "./helpers/request-overrides/request-overrides.ts";
import { blockedPluginParams } from "./helpers/request-overrides/blocked-plugin-params.ts";
import { toolTimeouts } from "./helpers/request-overrides/tool-timeouts.ts";
import {
  disconnectedResponse,
  withWriteQueue,
} from "./rpc/write-queue/write-queue.ts";
import { markStillRunning } from "./rpc/write-queue/still-running.ts";
import { endUndoStep } from "./rpc/remote-script/forwarded/end-undo-step.ts";
import { nodeError, nodeInfo, nodeWarn } from "./node-for-max-logger.ts";
import {
  handleNodeRequest,
  registerNodeRoute,
} from "./rpc/node-request-protocol.ts";
import { V8_STARTED_ROUTE } from "#src/shared/max/contracts/v8-started-contract.ts";

// Re-export for convenience so existing consumers can keep importing from here
export { type RequestOverrides } from "./helpers/request-overrides/request-overrides.ts";

export interface McpResponseContent {
  type: string;
  text: string;
}

export interface McpResponse {
  content: McpResponseContent[];
  isError?: boolean;
  /**
   * Structured error category. Set only at specific error origins (currently
   * just the tool-call timeout) so transports can distinguish a timeout from
   * an ordinary tool error without string-matching the message.
   */
  errorCode?: McpErrorCode;
  /**
   * Warnings V8 raised while handling the request. Consumed and deleted in
   * handleLiveApiResult, where they become WARNING: content items, so it never
   * reaches the SDK.
   */
  warnings?: string[];
  /**
   * Paths of the audio files V8 wants attached, already checked by the
   * sample-audio route. Consumed and deleted in attachSampleAudio, except on an
   * answer that came too late to use.
   */
  audioFiles?: string[];
}

/** What V8 sends: a response, plus sidecars Node consumes. */
interface WireResponse extends McpResponse {
  /** V8 proved the call changed nothing in the Set; see changed-nothing.ts */
  changedNothing?: boolean;
}

interface PendingRequest {
  resolve: (value: McpResponse) => void;
  timeout: ReturnType<typeof setTimeout>;
}

// Generate silent WAV on module load
const silenceWavPath = ensureSilenceWav();

// Map to store pending requests and their resolve functions
const pendingRequests = new Map<string, PendingRequest>();

/**
 * How long to wait for V8 to answer a timed-out call before giving up on it.
 * Every wait inside V8 ends by the call's deadline or within 45s, so a late
 * answer that hasn't come by then isn't coming (V8's script was reloaded, or V8
 * is stuck).
 */
export const LATE_ANSWER_CAP_MS = 55_000;

/** Timed-out calls V8 may still be running; each entry takes the late answer. */
const lateRequests = new Map<string, (answer: McpResponse | null) => void>();

/**
 * Send a tool call to the Max v8 environment
 *
 * @param tool - Tool name to call
 * @param args - Arguments for the tool
 * @param overrides - Optional per-request context overrides (e.g. used by the
 *   REST `?format=` and `?timeoutMs=` query params)
 * @param waitedMs - Time the call already spent, out of its timeout, before it
 *   was sent (link check and write queue)
 * @returns Tool execution result
 */
function sendToolCall(
  tool: string,
  args: object,
  overrides?: RequestOverrides,
  waitedMs = 0,
): Promise<McpResponse> {
  const argsJSON = JSON.stringify(args);
  const effectiveTimeoutMs = overrides?.timeoutMs ?? toolTimeouts().mcpMs;
  const remainingMs = effectiveTimeoutMs - waitedMs;
  const contextJSON = JSON.stringify({
    ...overrides,
    // V8 sets its deadline from this, so it gets only what is left.
    timeoutMs: remainingMs,
    silenceWavPath,
    blockedPluginParams: blockedPluginParams(),
  });
  const waitedText =
    waitedMs > 0 ? ` (${waitedMs}ms of it waiting to be sent)` : "";
  const requestId = crypto.randomUUID();

  // mcp_request isn't chunked, and Max would cut a long atom short.
  const advice = "Not run. Send less in one call. Nothing changed.";
  const parts: Array<[string, string]> = [
    ["args", argsJSON],
    ["context", contextJSON],
  ];
  const tooLarge = parts
    .map(([part, json]) =>
      oversizedSingleMessageError(
        json,
        `Tool call '${tool}' ${part}`,
        advice,
        MAX_NODE_TO_V8_BYTES,
      ),
    )
    .find((error) => error != null);

  if (tooLarge != null) {
    const response = formatErrorResponse(tooLarge);

    markChangedNothing(response);

    return Promise.resolve(response);
  }

  nodeInfo(`Handling tool call: ${tool}(${argsJSON}) [requestId=${requestId}]`);

  // Return a promise that will be resolved when Max responds or timeout
  return new Promise((resolve) => {
    // Send the request to Max as JSON (with context)
    // If outlet fails, resolve immediately with error (don't wait for timeout)
    Max.outlet("mcp_request", requestId, tool, argsJSON, contextJSON).catch(
      (error: unknown) => {
        const pending = pendingRequests.get(requestId);

        if (pending) {
          clearTimeout(pending.timeout);
          pendingRequests.delete(requestId);
        }

        const msg = errorMessage(error);

        resolve(
          formatErrorResponse(
            msg.length > 0
              ? msg
              : `Error sending message to ${tool}: ${String(error)}`,
          ),
        );
      },
    );

    pendingRequests.set(requestId, {
      resolve,
      // Every other path clears this timer first, so a request is still pending.
      timeout: setTimeout(() => {
        pendingRequests.delete(requestId);
        // Resolve, never reject, and tag it "timeout" so the REST route maps
        // it to HTTP 504. The message must not read as "nothing happened": V8
        // runs the tool synchronously with no cancellation channel, so the Set
        // is likely still being mutated as this resolves.
        const response = formatErrorResponse(
          `Tool call '${tool}' timed out after ${effectiveTimeoutMs}ms${waitedText}. ` +
            `Live may still be applying it — wait, then re-read before acting.`,
          "timeout",
        );

        // Busy or unreachable: later calls find out without a full timeout.
        recheckLinkAfterTimeout();

        // So the write queue holds the next write until V8 is done.
        markStillRunning(response, waitForLateAnswer(requestId, tool));
        resolve(response);
      }, remainingMs),
    });
  });
}

/**
 * @returns The refusal for a call the device can't hear
 */
function deadLinkResponse(): McpResponse {
  // After a timed-out call, silence usually means Live is still busy with it.
  const response = formatErrorResponse(
    linkDownCause() === "timeout"
      ? "Not run: Live is still busy with an earlier call. Wait and retry. " +
          "Nothing changed. If it never clears, check that Live's audio isn't off."
      : `Not run: Producer Pal's device isn't answering its server. ${LINK_DOWN_ADVICE} ` +
          "If Live is just busy, wait and retry. Nothing changed.",
  );

  markChangedNothing(response);

  return response;
}

/**
 * Wait for V8 to answer a call Node already timed out, up to LATE_ANSWER_CAP_MS.
 * @param requestId - The timed-out request
 * @param tool - Tool name, for the log
 * @returns V8's late answer, or null when the cap runs out
 */
function waitForLateAnswer(
  requestId: string,
  tool: string,
): Promise<McpResponse | null> {
  return new Promise((resolve) => {
    const cap = setTimeout(() => {
      lateRequests.delete(requestId);
      nodeWarn(
        `No late answer for timed-out ${tool} after ${LATE_ANSWER_CAP_MS}ms; ` +
          `giving up on it [requestId=${requestId}]`,
      );
      resolve(null);
    }, LATE_ANSWER_CAP_MS);

    // Don't keep Node alive just for this.
    cap.unref();
    lateRequests.set(requestId, (answer) => {
      clearTimeout(cap);
      lateRequests.delete(requestId);
      resolve(answer);
    });
  });
}

/**
 * Register the route V8 calls when its script loads. A load drops every call
 * V8 had, so the ones still waiting are answered now and the timed-out ones
 * stop holding the write queue for a late answer that can't come.
 */
export function registerV8StartedRoute(): void {
  registerNodeRoute(V8_STARTED_ROUTE, () => {
    for (const [requestId, pending] of pendingRequests) {
      clearTimeout(pending.timeout);
      pendingRequests.delete(requestId);
      pending.resolve(
        formatErrorResponse(
          "Producer Pal's Live API adapter restarted while this call was running. " +
            "It may have partly applied: re-read before acting.",
        ),
      );
    }

    for (const giveUp of lateRequests.values()) {
      giveUp(null);
    }

    return {};
  });
}

/**
 * Every tool call into V8 goes through here, MCP and REST alike. Write calls
 * run one at a time (see write-queue.ts), each closed as its own undo step.
 */
const queuedCall = withWriteQueue(
  sendToolCall,
  () => toolTimeouts().mcpMs,
  endUndoStep,
);

/**
 * Send a tool call and attach the audio files its answer asks for.
 *
 * @param tool - Tool name to call
 * @param args - Arguments for the tool
 * @param overrides - Optional per-request overrides
 * @returns Tool execution result
 */
async function callLiveApi(
  tool: string,
  args: object,
  overrides?: RequestOverrides,
): Promise<McpResponse> {
  if (tool === "ppal-listen") {
    return await listen(args, callIfLinked, overrides, sendToolCall);
  }

  return await attachSampleAudio(
    await callIfLinked(tool, args, overrides),
    overrides?.signal,
  );
}

/**
 * Send a tool call, first checking the link if the device didn't answer its
 * last check, rather than wait out a whole timeout on a call it can't hear.
 * The check runs ahead of the queue, so a call isn't held behind a timed-out
 * write whose late answer can't come, and its time comes out of the call's.
 *
 * @param tool - Tool name to call
 * @param args - Arguments for the tool
 * @param overrides - Optional per-request overrides
 * @returns Tool execution result
 */
async function callIfLinked(
  tool: string,
  args: object,
  overrides?: RequestOverrides,
): Promise<McpResponse> {
  if (!isLinkDown()) {
    return await queuedCall(tool, args, overrides);
  }

  const signal = overrides?.signal;
  const limitMs = overrides?.timeoutMs ?? toolTimeouts().mcpMs;
  const startedAt = Date.now();
  const answered = await linkCheck(Math.min(LINK_RECHECK_MS, limitMs), signal);

  if (signal?.aborted === true) {
    return disconnectedResponse();
  }

  return answered
    ? await queuedCall(tool, args, overrides, Date.now() - startedAt)
    : deadLinkResponse();
}

/**
 * Handle Live API result from Max
 *
 * @param args - Request ID followed by the payload chunks and END_OF_CHUNKS
 */
function handleLiveApiResult(...args: unknown[]): void {
  const [requestId, ...params] = args as [string, ...unknown[]];

  nodeInfo(`mcp_response(requestId=${requestId}, params=${params.length})`);

  const pendingRequest = pendingRequests.get(requestId);
  const resolve = pendingRequest?.resolve;

  if (pendingRequest) {
    clearTimeout(pendingRequest.timeout);
    pendingRequests.delete(requestId);
  }

  const answer = parseLiveApiResult(params);

  if (resolve) {
    resolve(answer);

    return;
  }

  // No one is left to attach its files.
  void deleteDecodedWavs(answer.audioFiles ?? []);

  const takeLateAnswer = lateRequests.get(requestId);

  if (takeLateAnswer) {
    // Its caller already got the timeout; only the write queue is waiting.
    nodeInfo(`Late answer for timed-out request ${requestId}`);
    takeLateAnswer(answer);
  } else {
    nodeInfo(`Received response for unknown request ID: ${requestId}`);
  }
}

/**
 * Turn V8's answer into a response, with its warnings appended.
 * @param params - The payload chunks and END_OF_CHUNKS
 * @returns The response, or an error response when it can't be read
 */
function parseLiveApiResult(params: unknown[]): McpResponse {
  try {
    const result = JSON.parse(reassembleChunks(params)) as WireResponse;
    const warnings = result.warnings ?? [];

    delete result.warnings;

    if (result.changedNothing === true) {
      markChangedNothing(result);
    }

    delete result.changedNothing;

    const resultLength = result.content.reduce(
      (sum: number, { text }: { text: string }) => sum + text.length,
      0,
    );
    const warningTextLength = appendWarnings(result, warnings);

    nodeInfo(
      `Tool call result metrics: ${JSON.stringify({
        resultLength,
        warningCount: warnings.length,
        warningTextLength,
      })}`,
    );

    return result;
  } catch (error) {
    return formatErrorResponse(
      `Error parsing tool result from Max: ${String(error)}`,
    );
  }
}

/**
 * Push warnings onto the response as WARNING: content items, collapsing
 * repeats. A tool that loops over N clips re-runs the same interpretation N
 * times, so one bad note relays N identical warnings; the copies cost the model
 * context without telling it anything the count doesn't.
 *
 * @param result - Response to append to, mutated in place
 * @param warnings - Warning messages in the order V8 raised them
 * @returns Total length of the appended text, for the metrics log
 */
function appendWarnings(result: McpResponse, warnings: string[]): number {
  const counts = new Map<string, number>();

  for (const warning of warnings) {
    if (warning.length > 0) {
      counts.set(warning, (counts.get(warning) ?? 0) + 1);
    }
  }

  let textLength = 0;

  for (const [msg, count] of counts) {
    const repeats = count > 1 ? ` (x${count})` : "";
    const text = `${WARNING_PREFIX}${msg}${repeats}`;

    result.content.push({ type: "text", text });
    textLength += text.length;
  }

  return textLength;
}

Max.addHandler("mcp_response", handleLiveApiResult);

// Handler for code execution requests from V8
Max.addHandler("code_exec_request", (...args: unknown[]) => {
  const [requestId, requestJson] = args as [string, string];

  handleCodeExecRequest(requestId, requestJson).catch((error) => {
    nodeError(`Error handling code_exec_request: ${String(error)}`);
  });
});

// Handler for generic node_request RPC calls from V8
Max.addHandler("node_request", (...args: unknown[]) => {
  const [requestId, requestJson] = args as [string, string];

  handleNodeRequest(requestId, requestJson).catch((error) => {
    nodeError(`Error handling node_request: ${String(error)}`);
  });
});

// Export individual functions for testing
export { callLiveApi, handleLiveApiResult };
