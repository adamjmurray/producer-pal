// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { readFileSync } from "node:fs";
import Max from "max-api";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_TIMEOUT_MS } from "#src/shared/config.ts";
import {
  END_OF_CHUNKS,
  MAX_NODE_TO_V8_BYTES,
} from "#src/shared/mcp-responses.ts";
import { ensureSilenceWav } from "../../rpc/audio-files/silent-wav-generator.ts";
import {
  callLiveApi,
  handleLiveApiResult,
  type RequestOverrides,
} from "../../max-api-adapter.ts";
import { setTimeoutForTesting } from "../../helpers/request-overrides/tool-timeouts.ts";

// The adapter puts this in every contextJSON. Asked for rather than spelled
// out: it sits under the OS temp dir, which differs per machine.
const SILENCE_WAV_PATH = ensureSilenceWav();

// Mock the code-exec-protocol module so we can verify the handler delegates correctly
// Tested on its own. A real undo-step end here holds the queue between tests
// while its request fails, so the next test's write waits.
// These tests have no device to answer a link check; dead-link.test.ts covers it.
vi.mock(import("../../rpc/link-check/link-check.ts"), async (original) => ({
  ...(await original()),
  isLinkDown: () => false,
  recheckLinkAfterTimeout: vi.fn(),
}));

vi.mock(
  import("#src/mcp-server/rpc/remote-script/forwarded/end-undo-step.ts"),
  () => ({ endUndoStep: vi.fn(() => undefined) }),
);

vi.mock(import("../../code-exec-protocol.ts"), () => ({
  handleCodeExecRequest: vi.fn().mockResolvedValue(undefined),
}));

vi.mock(import("../../rpc/node-request-protocol.ts"), () => ({
  handleNodeRequest: vi.fn().mockResolvedValue(undefined),
}));

import { isChangedNothing } from "../../rpc/remote-script/forwarded/changed-nothing.ts";
import { endUndoStep } from "../../rpc/remote-script/forwarded/end-undo-step.ts";
import { handleCodeExecRequest } from "../../code-exec-protocol.ts";
import { handleNodeRequest } from "../../rpc/node-request-protocol.ts";

// Capture the timeoutMs handler before mocks are cleared
let timeoutMsHandler: ((input: unknown) => void) | undefined;
let codeExecRequestHandler: ((...args: unknown[]) => void) | undefined;
let nodeRequestHandler: ((...args: unknown[]) => void) | undefined;

const timeoutMsCall = (
  Max.addHandler as ReturnType<typeof vi.fn>
).mock.calls.find((call: unknown[]) => call[0] === "timeoutMs") as
  | unknown[]
  | undefined;

if (timeoutMsCall) {
  timeoutMsHandler = timeoutMsCall[1] as (input: unknown) => void;
}

const codeExecCall = (
  Max.addHandler as ReturnType<typeof vi.fn>
).mock.calls.find((call: unknown[]) => call[0] === "code_exec_request") as
  | unknown[]
  | undefined;

if (codeExecCall) {
  codeExecRequestHandler = codeExecCall[1] as (...args: unknown[]) => void;
}

const nodeRequestCall = (
  Max.addHandler as ReturnType<typeof vi.fn>
).mock.calls.find((call: unknown[]) => call[0] === "node_request") as
  | unknown[]
  | undefined;

if (nodeRequestCall) {
  nodeRequestHandler = nodeRequestCall[1] as (...args: unknown[]) => void;
}

interface PendingRequestResult {
  promise: Promise<{
    content: Array<{ type: string; text: string }>;
    isError?: boolean;
  }>;
  requestId: string;
}

/**
 * Helper to set up a pending request and get its ID.
 *
 * @param tool - Tool name
 * @param args - Tool arguments
 * @param overrides - RequestOverrides passed through to callLiveApi
 * @returns Promise and request ID
 */
function setupPendingRequest(
  tool = "test-tool",
  args = {},
  overrides?: RequestOverrides,
): PendingRequestResult {
  Max.outlet = vi.fn().mockResolvedValue(undefined);
  const promise = callLiveApi(tool, args, overrides);
  const requestId = (Max.outlet as ReturnType<typeof vi.fn>).mock
    .calls[0]![1] as string;

  return { promise, requestId };
}

/**
 * Fire a request, hand Max its reply back in one chunk, and resolve it.
 *
 * @param mockResult - The tool result Max sends back
 * @returns The resolved MCP response
 */
async function resolveWithResult(
  mockResult: unknown,
): Promise<Awaited<PendingRequestResult["promise"]>> {
  const { promise, requestId } = setupPendingRequest();

  handleLiveApiResult(requestId, JSON.stringify(mockResult), END_OF_CHUNKS);

  return await promise;
}

/**
 * Fire a `callLiveApi` call and return the parsed contextJSON Max received.
 * Re-installs `Max.outlet` as a fresh mock for each call.
 *
 * @param overrides - RequestOverrides passed through to callLiveApi
 * @returns Parsed contextJSON as a record
 */
function captureContextJSON(
  overrides?: RequestOverrides,
): Record<string, unknown> {
  Max.outlet = vi.fn().mockResolvedValue(undefined);
  void callLiveApi("test-tool", {}, overrides);

  const callArgs = (Max.outlet as ReturnType<typeof vi.fn>).mock.calls[0]!;
  const contextJSON = callArgs[4] as string;

  return JSON.parse(contextJSON) as Record<string, unknown>;
}

/**
 * Start two writes, the second queued behind the first.
 * @param overrides - The second write's overrides
 * @returns The outlet mock and both writes' results
 */
function startTwoWrites(overrides?: RequestOverrides): {
  outlet: ReturnType<typeof vi.mocked<typeof Max.outlet>>;
  first: ReturnType<typeof callLiveApi>;
  second: ReturnType<typeof callLiveApi>;
} {
  setTimeoutForTesting(MAX_TIMEOUT_MS);
  Max.outlet = vi.fn().mockResolvedValue(undefined);

  return {
    outlet: vi.mocked(Max.outlet),
    first: callLiveApi("ppal-create-track", {}),
    second: callLiveApi("ppal-update-clip", {}, overrides),
  };
}

describe("Max API Adapter", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("callLiveApi", () => {
    beforeEach(() => {
      vi.clearAllMocks();
    });

    it("should create a request with unique ID and call Max.outlet", async () => {
      const promise = callLiveApi("test-tool", { arg1: "value1" });

      expect(Max.outlet).toHaveBeenCalledWith(
        "mcp_request",
        expect.any(String), // requestId
        "test-tool", // tool
        '{"arg1":"value1"}', // argsJSON
        expect.stringContaining("silenceWavPath"), // contextJSON
      );

      // Get the requestId from the outlet call
      const callArgs = (Max.outlet as ReturnType<typeof vi.fn>).mock.calls[0]!;
      const requestId = callArgs[1] as string;

      expect(typeof requestId).toBe("string");
      expect(callArgs[2]).toBe("test-tool");
      expect(callArgs[3]).toBe('{"arg1":"value1"}');

      // Manually trigger the response using handleLiveApiResult with chunked format
      handleLiveApiResult(
        requestId,
        JSON.stringify({ content: [{ type: "text", text: "test response" }] }),
        END_OF_CHUNKS,
      );

      const result = await promise;

      expect(result.content[0]!.text).toBe("test response");
    });

    /**
     * Args whose JSON is exactly `bytes` long.
     * @param bytes - Wanted JSON size
     * @returns The args
     */
    function argsOfBytes(bytes: number): { text: string } {
      return { text: "x".repeat(bytes - JSON.stringify({ text: "" }).length) };
    }

    it("sends args of exactly the Node-to-V8 cap", async () => {
      const args = argsOfBytes(MAX_NODE_TO_V8_BYTES);
      const { promise, requestId } = setupPendingRequest("test-tool", args);

      expect(Max.outlet).toHaveBeenCalledTimes(1);
      handleLiveApiResult(
        requestId,
        JSON.stringify({ content: [{ type: "text", text: "ok" }] }),
        END_OF_CHUNKS,
      );
      const result = await promise;

      expect(result.isError).toBeUndefined();
    });

    it("sends multibyte args between 30,000 and the cap", async () => {
      // 10,500 chars, 31,500 bytes: Max passes it intact.
      const { promise, requestId } = setupPendingRequest("test-tool", {
        text: "あ".repeat(10_500),
      });

      expect(Max.outlet).toHaveBeenCalledTimes(1);
      handleLiveApiResult(
        requestId,
        JSON.stringify({ content: [{ type: "text", text: "ok" }] }),
        END_OF_CHUNKS,
      );
      await promise;
    });

    it("refuses args one byte over the Node-to-V8 cap", async () => {
      const result = await callLiveApi(
        "test-tool",
        argsOfBytes(MAX_NODE_TO_V8_BYTES + 1),
      );

      expect(Max.outlet).not.toHaveBeenCalled();
      expect(result.isError).toBe(true);
      expect(result.content[0]!.text).toContain(
        `args too large for a single Max IPC message: ${MAX_NODE_TO_V8_BYTES + 1} bytes exceeds ${MAX_NODE_TO_V8_BYTES}`,
      );
    });

    it("refuses a context over the Node-to-V8 cap", async () => {
      const overrides = {
        notation: "x".repeat(MAX_NODE_TO_V8_BYTES),
      } as unknown as RequestOverrides;
      const result = await callLiveApi("test-tool", {}, overrides);

      expect(Max.outlet).not.toHaveBeenCalled();
      expect(result.isError).toBe(true);
      expect(result.content[0]!.text).toContain(
        "Tool call 'test-tool' context too large for a single Max IPC message",
      );
      expect(isChangedNothing(result)).toBe(true);
    });

    it("refuses an oversized request without sending it", async () => {
      // 15,000 chars but 45,000 bytes: only a byte count catches it.
      const result = await callLiveApi("test-tool", {
        text: "あ".repeat(15_000),
      });

      expect(Max.outlet).not.toHaveBeenCalled();
      expect(result.isError).toBe(true);
      expect(result.content[0]!.text).toContain(
        "Tool call 'test-tool' args too large for a single Max IPC message",
      );
      expect(result.content[0]!.text).toMatch(/Nothing changed\.$/);
      // Not run, so ending the undo step must not treat it as a change.
      expect(isChangedNothing(result)).toBe(true);
    });

    it("should timeout after specified timeout period", async () => {
      // Set a short timeout for fast testing
      setTimeoutForTesting(2);

      // Replace Max.outlet with a simple mock that doesn't auto-respond
      Max.outlet = vi.fn().mockResolvedValue(undefined);

      const result = await callLiveApi("test-tool", {});

      // Should resolve with isError: true instead of rejecting, and carry the
      // "timeout" discriminator so the REST route can map it to HTTP 504.
      expect(result).toStrictEqual({
        content: [
          {
            type: "text",
            text:
              "Tool call 'test-tool' timed out after 2ms. " +
              "Live may still be applying it — wait, then re-read before acting.",
          },
        ],
        isError: true,
        errorCode: "timeout",
      });

      expect(Max.outlet).toHaveBeenCalled();
    });

    it("should use default timeout when not specified", async () => {
      const promise = callLiveApi("test-tool", {});

      // We can't easily test the exact timeout, but we can verify the call was made
      expect(Max.outlet).toHaveBeenCalled();

      // Manually trigger response
      const callArgs = (Max.outlet as ReturnType<typeof vi.fn>).mock.calls[0]!;
      const requestId = callArgs[1] as string;

      handleLiveApiResult(
        requestId,
        JSON.stringify({ content: [{ type: "text", text: "test response" }] }),
        END_OF_CHUNKS,
      );

      await promise;
    });

    it("should handle Max.outlet rejecting with an error", async () => {
      const errorMessage = "Simulated Max error";

      Max.outlet = vi.fn().mockRejectedValue(new Error(errorMessage));

      const result = await callLiveApi("test-tool", {});

      expect(result).toStrictEqual({
        content: [
          {
            type: "text",
            text: errorMessage,
          },
        ],
        isError: true,
      });
    });

    it("should handle Max.outlet rejecting with an error with no message", async () => {
      Max.outlet = vi.fn().mockRejectedValue(new Error());

      const result = await callLiveApi("test-tool", {});

      expect(result).toStrictEqual({
        content: [
          {
            type: "text",
            text: "Error sending message to test-tool: Error",
          },
        ],
        isError: true,
      });
    });

    // The timeout already answered and dropped the request, so the late
    // rejection has nothing left to clean up and must not throw on its way out.
    it("should tolerate Max.outlet rejecting after the call timed out", async () => {
      setTimeoutForTesting(2);

      let rejectOutlet: (error: Error) => void = () => undefined;

      Max.outlet = vi.fn().mockReturnValue(
        new Promise((_resolve, reject) => {
          rejectOutlet = reject;
        }),
      );

      const result = await callLiveApi("test-tool", {});

      expect(result.errorCode).toBe("timeout");

      rejectOutlet(new Error("too late"));
      await new Promise((resolve) => setTimeout(resolve, 5));

      // The timeout's answer stands.
      expect(result.errorCode).toBe("timeout");
    });

    it("should merge compactOutput override into contextJSON", async () => {
      const context = captureContextJSON({ compactOutput: false });

      expect(context).toStrictEqual({
        silenceWavPath: SILENCE_WAV_PATH,
        timeoutMs: 2,
        compactOutput: false,
      });
      expect(context).toHaveProperty("silenceWavPath");
      expect(context).toHaveProperty("timeoutMs");
    });

    it("should override timeoutMs in contextJSON when provided", async () => {
      const context = captureContextJSON({ timeoutMs: 1234 });

      expect(context).toStrictEqual({
        silenceWavPath: SILENCE_WAV_PATH,
        timeoutMs: 1234,
      });
    });

    it("should use timeoutMs override for the actual timeout deadline", async () => {
      Max.outlet = vi.fn().mockResolvedValue(undefined);

      const result = await callLiveApi("test-tool", {}, { timeoutMs: 2 });

      expect(result).toStrictEqual({
        content: [
          {
            type: "text",
            text:
              "Tool call 'test-tool' timed out after 2ms. " +
              "Live may still be applying it — wait, then re-read before acting.",
          },
        ],
        isError: true,
        errorCode: "timeout",
      });
    });

    it("should omit compactOutput from contextJSON when overrides not provided", async () => {
      const context = captureContextJSON();

      expect(context).not.toHaveProperty("compactOutput");
    });

    it("should not let overrides override silenceWavPath", async () => {
      // Cast through unknown to bypass the RequestOverrides type — we want to
      // prove the adapter ignores rogue silenceWavPath fields even if a caller
      // somehow smuggles one in.
      const context = captureContextJSON({
        silenceWavPath: "/evil/path.wav",
      } as unknown as RequestOverrides);

      expect(context.silenceWavPath).not.toBe("/evil/path.wav");
      expect(typeof context.silenceWavPath).toBe("string");
    });

    it("should send write calls to V8 one at a time", async () => {
      const { outlet, first, second } = startTwoWrites();

      await vi.waitFor(() => expect(outlet).toHaveBeenCalledTimes(1));
      handleLiveApiResult(outlet.mock.calls[0]![1], "{}", END_OF_CHUNKS);
      await first;
      await vi.waitFor(() => expect(outlet).toHaveBeenCalledTimes(2));
      expect(outlet.mock.calls[1]![2]).toBe("ppal-update-clip");
      handleLiveApiResult(outlet.mock.calls[1]![1], "{}", END_OF_CHUNKS);
      await second;
    });

    it("should end a write's undo step with its answer, but not a read's", async () => {
      Max.outlet = vi.fn().mockResolvedValue(undefined);
      const outlet = vi.mocked(Max.outlet);
      const write = callLiveApi("ppal-create-track", { a: 1 });

      await vi.waitFor(() => expect(outlet).toHaveBeenCalledTimes(1));
      handleLiveApiResult(outlet.mock.calls[0]![1], "{}", END_OF_CHUNKS);
      const answer = await write;

      expect(endUndoStep).toHaveBeenCalledExactlyOnceWith(
        "ppal-create-track",
        { a: 1 },
        answer,
      );

      await resolveWithResult({ content: [] });
      expect(endUndoStep).toHaveBeenCalledTimes(1);
    });

    it("should count queue time in a queued write's timeout", async () => {
      vi.useFakeTimers();

      try {
        const { outlet, first, second } = startTwoWrites({ timeoutMs: 400 });

        await vi.advanceTimersByTimeAsync(150);
        handleLiveApiResult(outlet.mock.calls[0]![1], "{}", END_OF_CHUNKS);
        await first;
        await vi.advanceTimersByTimeAsync(0);

        const context = JSON.parse(outlet.mock.calls[1]![4] as string) as {
          timeoutMs: number;
        };

        expect(context.timeoutMs).toBe(250);

        await vi.advanceTimersByTimeAsync(250);
        const result = await second;

        expect(result.content[0]?.text).toBe(
          "Tool call 'ppal-update-clip' timed out after 400ms (150ms of it " +
            "waiting to be sent). Live may still be applying it — " +
            "wait, then re-read before acting.",
        );

        // V8's late answer frees the queue for the tests after this one.
        handleLiveApiResult(outlet.mock.calls[1]![1], "{}", END_OF_CHUNKS);
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe("timeoutMs handler", () => {
    it.each([5000, 0, "invalid"])(
      "ignores the device's Timeout control sending %s",
      (value) => {
        vi.clearAllMocks();
        setTimeoutForTesting(1234);

        expect(timeoutMsHandler).toBeDefined();
        timeoutMsHandler!(value);

        expect(Max.post).not.toHaveBeenCalled();
        expect(captureContextJSON().timeoutMs).toBe(1234);
      },
    );
  });

  describe("handleLiveApiResult", () => {
    beforeEach(() => {
      vi.clearAllMocks();
    });

    it("should handle valid response with matching request ID", async () => {
      // Ensure Max.outlet is mocked properly and returns a promise
      Max.outlet = vi.fn().mockResolvedValue(undefined);

      // Start a request to create a pending request
      const promise = callLiveApi("test-tool", {});

      // Get the request ID from the outlet call
      const callArgs = (Max.outlet as ReturnType<typeof vi.fn>).mock.calls[0]!;
      const requestId = callArgs[1] as string;

      // Simulate the response
      const mockResult = { content: [{ type: "text", text: "success" }] };

      handleLiveApiResult(requestId, JSON.stringify(mockResult), END_OF_CHUNKS);

      const result = await promise;

      expect(result).toStrictEqual(mockResult);
    });

    it("should turn the warnings sidecar into content items", async () => {
      const result = await resolveWithResult({
        content: [{ type: "text", text: "success" }],
        warnings: ["Warning 1", "Warning 2"],
      });

      expect(result).toStrictEqual({
        content: [
          { type: "text", text: "success" },
          { type: "text", text: "WARNING: Warning 1" },
          { type: "text", text: "WARNING: Warning 2" },
        ],
      });
    });

    it("should keep the changedNothing sidecar off the response, but note it", async () => {
      const result = await resolveWithResult({
        content: [{ type: "text", text: "success" }],
        changedNothing: true,
      });

      expect(result).toStrictEqual({
        content: [{ type: "text", text: "success" }],
      });
      expect(isChangedNothing(result)).toBe(true);
    });

    it("should not note a response V8 didn't prove changed nothing", async () => {
      const result = await resolveWithResult({
        content: [{ type: "text", text: "success" }],
        changedNothing: false,
      });

      expect(result).toStrictEqual({
        content: [{ type: "text", text: "success" }],
      });
      expect(isChangedNothing(result)).toBe(false);
    });

    it("should turn the audioFiles sidecar into content items", async () => {
      const result = await resolveWithResult({
        content: [{ type: "text", text: "{}" }],
        audioFiles: ["/no/such/file.wav"],
      });

      expect(result).toStrictEqual({
        content: [
          { type: "text", text: "{}" },
          {
            type: "text",
            text: "WARNING: sample-audio not attached: can't read /no/such/file.wav",
          },
        ],
      });
    });

    it("should attach an audio file that is there, after the warnings", async () => {
      const file = ensureSilenceWav();
      const result = await resolveWithResult({
        content: [{ type: "text", text: "{}" }],
        warnings: ["careful"],
        audioFiles: [file],
      });

      expect(result).toStrictEqual({
        content: [
          { type: "text", text: "{}" },
          { type: "text", text: "WARNING: careful" },
          {
            type: "audio",
            data: readFileSync(file, "base64"),
            mimeType: "audio/wav",
          },
        ],
      });
    });

    it("should skip the audio files of an aborted request", async () => {
      const request = new AbortController();
      const { promise, requestId } = setupPendingRequest(
        "ppal-read-clip",
        {},
        { signal: request.signal },
      );
      const file = ensureSilenceWav();

      request.abort();

      handleLiveApiResult(
        requestId,
        JSON.stringify({ content: [], audioFiles: [file] }),
        END_OF_CHUNKS,
      );

      const { content } = await promise;

      expect(content).toStrictEqual([
        {
          type: "text",
          text: `WARNING: sample-audio not attached: ran out of time reading ${file}`,
        },
      ]);
    });

    it("should filter out empty warnings", async () => {
      const result = await resolveWithResult({
        content: [{ type: "text", text: "success" }],
        warnings: ["Real warning", ""],
      });

      expect(result.content).toStrictEqual([
        { type: "text", text: "success" },
        { type: "text", text: "WARNING: Real warning" },
      ]);
    });

    it("should collapse repeats of the same warning into one, with a count", async () => {
      const result = await resolveWithResult({
        content: [{ type: "text", text: "success" }],
        warnings: [
          "ignoring 1 invalid note",
          "ignoring 1 invalid note",
          "something else",
          "ignoring 1 invalid note",
        ],
      });

      expect(result.content).toStrictEqual([
        { type: "text", text: "success" },
        { type: "text", text: "WARNING: ignoring 1 invalid note (x3)" },
        { type: "text", text: "WARNING: something else" },
      ]);
    });

    it("should handle unknown request ID", async () => {
      // Call with unknown request ID
      handleLiveApiResult(
        "unknown-id",
        JSON.stringify({ content: [] }),
        END_OF_CHUNKS,
      );

      // The logger uses console.info() which only logs when verbose mode is enabled
      // Since verbose is off by default in tests, Max.post is never called
      // This is actually correct behavior - the message should only log in verbose mode
      expect(Max.post).not.toHaveBeenCalled();
    });

    it("should handle malformed JSON response", async () => {
      const { promise, requestId } = setupPendingRequest();

      // Call with malformed JSON - this should resolve with an error response
      handleLiveApiResult(requestId, "{ malformed json", END_OF_CHUNKS);

      const result = await promise;

      // Should resolve with an error response instead of throwing or logging
      expect(result.isError).toBe(true);
      expect(result.content[0]!.text).toContain(
        "Error parsing tool result from Max",
      );
    });

    it("should clear timeout when response is received", async () => {
      const clearTimeoutSpy = vi.spyOn(global, "clearTimeout");
      const { promise, requestId } = setupPendingRequest();
      const mockResult = { content: [{ type: "text", text: "success" }] };

      handleLiveApiResult(requestId, JSON.stringify(mockResult), END_OF_CHUNKS);

      await promise;

      // Verify timeout was cleared
      expect(clearTimeoutSpy).toHaveBeenCalled();

      clearTimeoutSpy.mockRestore();
    });

    it("should handle chunked responses", async () => {
      const { promise, requestId } = setupPendingRequest();
      const mockResult = {
        content: [{ type: "text", text: "success" }],
        warnings: ["Warning 1"],
      };
      const jsonString = JSON.stringify(mockResult);
      const chunk1 = jsonString.slice(0, 10);
      const chunk2 = jsonString.slice(10);

      handleLiveApiResult(requestId, chunk1, chunk2, END_OF_CHUNKS);

      const result = await promise;

      expect(result.content).toStrictEqual([
        { type: "text", text: "success" },
        { type: "text", text: "WARNING: Warning 1" },
      ]);
    });

    it("should handle missing delimiter error", async () => {
      const { promise, requestId } = setupPendingRequest();

      // Simulate response without delimiter (should cause error)
      handleLiveApiResult(requestId, "chunk1", "chunk2");

      const result = await promise;

      expect(result.isError).toBe(true);
      expect(result.content[0]!.text).toContain("Missing END_OF_CHUNKS");
    });
  });

  describe("code_exec_request handler", () => {
    beforeEach(() => {
      vi.clearAllMocks();
    });

    it("should register a code_exec_request handler", () => {
      expect(codeExecRequestHandler).toBeDefined();
    });

    it("should delegate to handleCodeExecRequest with correct args", async () => {
      vi.mocked(handleCodeExecRequest).mockResolvedValue(undefined);

      codeExecRequestHandler!("req-123", '{"code":"1+1","globals":{}}');

      // Allow the microtask to process
      await vi.waitFor(() => {
        expect(handleCodeExecRequest).toHaveBeenCalledWith(
          "req-123",
          '{"code":"1+1","globals":{}}',
        );
      });
    });

    it("should log error when handleCodeExecRequest rejects", async () => {
      vi.mocked(handleCodeExecRequest).mockRejectedValue(
        new Error("handler failed"),
      );

      codeExecRequestHandler!("req-456", '{"code":"bad"}');

      // Allow the promise rejection to be caught and logged
      await vi.waitFor(() => {
        expect(Max.post).toHaveBeenCalledWith(
          expect.stringContaining("Error handling code_exec_request"),
          "error",
        );
      });
    });
  });

  describe("node_request handler", () => {
    beforeEach(() => {
      vi.clearAllMocks();
    });

    it("should register a node_request handler", () => {
      expect(nodeRequestHandler).toBeDefined();
    });

    it("should delegate to handleNodeRequest with correct args", async () => {
      vi.mocked(handleNodeRequest).mockResolvedValue(undefined);

      nodeRequestHandler!("req-123", '{"route":"library.search"}');

      await vi.waitFor(() => {
        expect(handleNodeRequest).toHaveBeenCalledWith(
          "req-123",
          '{"route":"library.search"}',
        );
      });
    });

    it("should log error when handleNodeRequest rejects", async () => {
      vi.mocked(handleNodeRequest).mockRejectedValue(
        new Error("handler failed"),
      );

      nodeRequestHandler!("req-456", '{"route":"bad"}');

      await vi.waitFor(() => {
        expect(Max.post).toHaveBeenCalledWith(
          expect.stringContaining("Error handling node_request"),
          "error",
        );
      });
    });
  });
});
