// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Max from "max-api";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_TIMEOUT_MS } from "#src/shared/config.ts";
import { END_OF_CHUNKS } from "#src/shared/mcp-responses.ts";
import { V8_STARTED_ROUTE } from "#src/shared/max/contracts/v8-started-contract.ts";
import { setTimeoutForTesting } from "../../helpers/request-overrides/tool-timeouts.ts";
import {
  callLiveApi,
  handleLiveApiResult,
  LATE_ANSWER_CAP_MS,
  registerV8StartedRoute,
} from "../../max-api-adapter.ts";
import {
  stubTempFolder,
  writeDecodedWav,
} from "#src/mcp-server/rpc/audio-files/decoded-wavs/decoded-wav-test-helpers.ts";
import {
  clearNodeRoutes,
  handleNodeRequest,
} from "#src/mcp-server/rpc/node-request-protocol.ts";
import { endUndoStep } from "#src/mcp-server/rpc/remote-script/forwarded/end-undo-step.ts";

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

const FIRST_TIMEOUT_MS = 100;

/**
 * Start a write that will time out, and a second write queued behind it with
 * room to wait out the late-answer cap.
 * @returns The outlet mock and both writes' results
 */
function startTimedOutWrite(): {
  outlet: ReturnType<typeof vi.mocked<typeof Max.outlet>>;
  first: ReturnType<typeof callLiveApi>;
  second: ReturnType<typeof callLiveApi>;
} {
  setTimeoutForTesting(FIRST_TIMEOUT_MS);
  Max.outlet = vi.fn().mockResolvedValue(undefined);

  return {
    outlet: vi.mocked(Max.outlet),
    first: callLiveApi("ppal-create-track", {}),
    second: callLiveApi(
      "ppal-update-clip",
      {},
      { timeoutMs: LATE_ANSWER_CAP_MS * 2 },
    ),
  };
}

/**
 * @param outlet - The outlet mock
 * @param index - Which call to answer
 */
function answer(
  outlet: ReturnType<typeof vi.mocked<typeof Max.outlet>>,
  index: number,
): void {
  handleLiveApiResult(
    outlet.mock.calls[index]![1],
    JSON.stringify({ content: [] }),
    END_OF_CHUNKS,
  );
}

describe("Max API Adapter: a timed-out write", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("holds the next write until V8 answers late", async () => {
    const { outlet, first, second } = startTimedOutWrite();

    await vi.advanceTimersByTimeAsync(FIRST_TIMEOUT_MS);
    const timedOut = await first;

    expect(timedOut.errorCode).toBe("timeout");
    await vi.advanceTimersByTimeAsync(1000);
    expect(outlet).toHaveBeenCalledTimes(1);
    expect(endUndoStep).not.toHaveBeenCalled();

    answer(outlet, 0);
    await vi.advanceTimersByTimeAsync(0);
    expect(endUndoStep).toHaveBeenCalledExactlyOnceWith(
      "ppal-create-track",
      {},
      { content: [] },
    );
    expect(outlet).toHaveBeenCalledTimes(2);
    expect(outlet.mock.calls[1]![2]).toBe("ppal-update-clip");

    answer(outlet, 1);
    const result = await second;

    expect(result.isError).toBeUndefined();
  });

  it("gives up waiting for the late answer after the cap", async () => {
    const { outlet, first, second } = startTimedOutWrite();

    await vi.advanceTimersByTimeAsync(FIRST_TIMEOUT_MS);
    await first;
    await vi.advanceTimersByTimeAsync(LATE_ANSWER_CAP_MS - 1);
    expect(outlet).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1);
    expect(outlet).toHaveBeenCalledTimes(2);

    // A late answer after the cap is for nobody.
    answer(outlet, 0);
    answer(outlet, 1);
    const result = await second;

    expect(result.isError).toBeUndefined();
    expect(endUndoStep).toHaveBeenCalledExactlyOnceWith(
      "ppal-update-clip",
      {},
      result,
    );
  });

  it.each([
    ["late", 0],
    ["for a call Node gave up on", LATE_ANSWER_CAP_MS],
  ])(
    "deletes the decoded WAVs of an answer that comes %s",
    async (_when, wait) => {
      const dir = mkdtempSync(join(tmpdir(), "ppal-late-"));

      try {
        const wav = writeDecodedWav(stubTempFolder(dir), "a.wav");
        const users = join(dir, "user.wav");

        writeFileSync(users, "wav");
        setTimeoutForTesting(FIRST_TIMEOUT_MS);
        Max.outlet = vi.fn().mockResolvedValue(undefined);

        const read = callLiveApi("ppal-read-clip", {});

        await vi.advanceTimersByTimeAsync(FIRST_TIMEOUT_MS);
        await read;
        await vi.advanceTimersByTimeAsync(wait);
        handleLiveApiResult(
          vi.mocked(Max.outlet).mock.calls[0]![1],
          JSON.stringify({ content: [], audioFiles: [users, wav] }),
          END_OF_CHUNKS,
        );
        vi.useRealTimers();

        await vi.waitFor(() => expect(existsSync(wav)).toBe(false));
        expect(existsSync(users)).toBe(true);
      } finally {
        vi.unstubAllEnvs();
        rmSync(dir, { recursive: true });
      }
    },
  );

  it("stops waiting for the late answer when V8's script loads again", async () => {
    clearNodeRoutes();
    registerV8StartedRoute();

    const { outlet, first, second } = startTimedOutWrite();

    await vi.advanceTimersByTimeAsync(FIRST_TIMEOUT_MS);
    await first;
    expect(outlet).toHaveBeenCalledTimes(1);

    await handleNodeRequest("1", JSON.stringify({ route: V8_STARTED_ROUTE }));
    await vi.advanceTimersByTimeAsync(0);

    // The second write went to V8, with no wait for the cap.
    const sent = outlet.mock.calls.filter(([name]) => name === "mcp_request");

    expect(sent).toHaveLength(2);
    answer(outlet, outlet.mock.calls.indexOf(sent[1]!));

    const result = await second;

    expect(result.isError).toBeUndefined();
  });

  it("answers a call V8 had when its script loads again", async () => {
    clearNodeRoutes();
    registerV8StartedRoute();
    setTimeoutForTesting(MAX_TIMEOUT_MS);
    Max.outlet = vi.fn().mockResolvedValue(undefined);

    const running = callLiveApi("ppal-read-live-set", {});

    await handleNodeRequest("1", JSON.stringify({ route: V8_STARTED_ROUTE }));

    const result = await running;

    expect(result.isError).toBe(true);
    expect(result.content[0]?.text).toContain("restarted while this call");
  });
});
