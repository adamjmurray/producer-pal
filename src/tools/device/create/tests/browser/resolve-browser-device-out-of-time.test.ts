// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Raising the tool timeout only helps a lookup its deadline cut short: one
// lookup never waits longer than REMOTE_SCRIPT_REQUEST_TIMEOUT_MS.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import { resolveBrowserDevice } from "#src/tools/device/create/helpers/browser-devices.ts";
import { REMOTE_SCRIPT_REQUEST_TIMEOUT_MS } from "#src/tools/device/create/helpers/remote-script-contract.ts";

vi.mock(
  import("#src/live-api-adapter/protocols/node-request-v8-protocol.ts"),
  () => ({
    requestNode: vi.fn(),
    handleNodeResponse: vi.fn(),
  }),
);

const START = 1_000_000;
const CUT_SHORT =
  "the request ran out of time searching Live's browser; nothing was " +
  "created, re-run it. If it keeps happening, ask the user to raise " +
  "mcpTimeoutSeconds (builtInTimeoutSeconds for Producer Pal's own chat or " +
  "REST) in ~/.producer-pal/settings.json, max 120";
const TOO_LONG =
  "Live's browser took too long to search; nothing was created, re-run it";

let now = START;

describe.each([
  ["cut short by the deadline", -1000, CUT_SHORT],
  // What is left of the default 58s and 120s timeouts.
  ["at the longest wait, with 9s to spare", 9000, TOO_LONG],
  ["at the longest wait, with 71s to spare", 71_000, TOO_LONG],
])("resolveBrowserDevice %s", (_, spareMs, reason) => {
  const deadline = START + REMOTE_SCRIPT_REQUEST_TIMEOUT_MS + spareMs;
  const failure = new Error(
    `could not look up "Pro-Q 4" in Live's browser: ${reason}`,
  );

  beforeEach(() => {
    now = START;
    vi.spyOn(Date, "now").mockImplementation(() => now);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("says why when the search ran out of time", async () => {
    vi.mocked(requestNode).mockResolvedValue({
      success: true,
      result: {
        available: true,
        error: "Live's browser did not answer within 8.5s",
        outOfTime: true,
      },
    });

    await expect(resolveBrowserDevice("Pro-Q 4", deadline)).rejects.toThrow(
      failure,
    );
  });

  it("says why when V8 stopped waiting", async () => {
    vi.mocked(requestNode).mockImplementation(async (_route, _args, waitMs) => {
      now += waitMs ?? 0;

      return { success: false, error: "timed out" };
    });

    await expect(resolveBrowserDevice("Pro-Q 4", deadline)).rejects.toThrow(
      failure,
    );
  });
});
